import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import { csvOutputFile } from "./csv-output-file.js";
import { isOneRosterCsvDataFileName, oneRosterCsvDataFileNames } from "./one-roster-csv-file.js";
import { oneRosterManifestRows, type OneRosterManifestSource } from "./one-roster-csv-manifest.js";
import { isOneRosterMetadataHeader } from "./one-roster-csv-metadata.js";
import {
  createAbsentManifestFileModes,
  packageWriteDiagnostic,
  type OneRosterCsvPackageWriteDiagnostic,
  type OneRosterCsvWriteOptions,
} from "./one-roster-csv-package-writer.js";
import {
  recordEncoder,
  type OneRosterCsvRecordByFileName,
  type OneRosterCsvSerializableFileName,
} from "./one-roster-csv-record-projection.js";
import { encodedRecordRow } from "./one-roster-csv-record-tables.js";
import { oneRosterCsvTableHeaders } from "./one-roster-csv-schema.js";
import type { OneRosterSuppliedFileMode } from "./one-roster-csv-table.js";
import { err, ok } from "./result.js";
import { exportZip, type OutputFile } from "./zip-compressor.js";
import type { OneRosterCsvZipOutput } from "./zip-write-stream.js";

/** A paged database cursor. An empty page signals end of input. */
export type OneRosterCsvRecordCursor<T> = {
  readonly read: (size: number) => Promise<readonly T[]>;
  readonly close: () => Promise<void>;
};

type Rows<T> = AsyncIterable<T> | Iterable<T>;
type Opened<T> = Rows<T> | OneRosterCsvRecordCursor<T>;
type TableInput<T> = {
  readonly mode: OneRosterSuppliedFileMode;
  readonly metadataHeaders?: readonly string[];
  readonly records: Rows<T> | (() => Opened<T> | Promise<Opened<T>>);
};

/** Single-pass tables keyed by canonical filename. Omit files that are absent. */
export type OneRosterCsvRecordStreams = {
  readonly [K in OneRosterCsvSerializableFileName]?: TableInput<OneRosterCsvRecordByFileName[K]>;
};

async function* iterate<T>(input: Rows<T>) {
  yield* input;
}

function readRecords<T>(
  fileName: OneRosterCsvSerializableFileName,
  source: TableInput<T>["records"],
) {
  const failure = () => [
    packageWriteDiagnostic({
      code: "write.record_source_failed",
      fileName,
      message: "OneRoster CSV record source could not be read.",
    }),
  ];
  return Stream.unwrap(
    Effect.gen(function* () {
      let closed = false;
      const input = yield* Effect.acquireRelease(
        Effect.tryPromise({
          try: async () => (typeof source === "function" ? source() : source),
          catch: failure,
        }),
        (opened) => {
          if (closed || Symbol.asyncIterator in opened || Symbol.iterator in opened)
            return Effect.void;
          // On interruption or row failure preserve the original outcome if cleanup also fails.
          return Effect.ignore(Effect.tryPromise({ try: () => opened.close(), catch: failure }));
        },
      );
      if (Symbol.asyncIterator in input || Symbol.iterator in input)
        return Stream.fromAsyncIterable(iterate(input), failure);

      return Stream.unfold(input, (cursor) =>
        Effect.tryPromise({
          try: async () => {
            const page = await cursor.read(128);
            if (page.length) return [page, cursor] as const;
            closed = true;
            await cursor.close();
            return undefined;
          },
          catch: failure,
        }),
      ).pipe(Stream.flattenIterable);
    }),
  );
}

function recordFile<K extends OneRosterCsvSerializableFileName>(
  fileName: K,
  table: TableInput<OneRosterCsvRecordByFileName[K]>,
  metadata: readonly string[],
  options: OneRosterCsvWriteOptions,
): OutputFile {
  const headers = oneRosterCsvTableHeaders[fileName];
  const encode = recordEncoder(fileName);
  const declared = new Set(metadata);
  const rows = Stream.suspend(() => {
    let count = 0;
    return readRecords(fileName, table.records).pipe(
      Stream.mapEffect((record) => {
        count++;
        const location = { fileName, rowNumber: record.rowNumber };
        if (record.lifecycle.mode !== table.mode)
          return Effect.fail([
            packageWriteDiagnostic({
              ...location,
              code: "write.table_mode_mismatch",
              field: "status",
              expected: table.mode,
              actual: record.lifecycle.mode,
              message: "Record lifecycle mode must match the declared table mode.",
            }),
          ]);
        if (Object.keys(record.metadata).some((key) => !declared.has(key)))
          return Effect.fail([
            packageWriteDiagnostic({
              ...location,
              code: "write.undeclared_metadata",
              message: "Record metadata contains a column missing from the declared headers.",
            }),
          ]);
        const row = encodedRecordRow(fileName, headers, metadata, record, encode(record));
        return row._tag === "err" ? Effect.fail([row.error]) : Effect.succeed(row.value);
      }),
      Stream.concat(
        Stream.suspend(() =>
          count
            ? Stream.empty
            : Stream.fail([
                packageWriteDiagnostic({
                  code: "write.empty_record_source",
                  fileName,
                  message: "A declared CSV table must contain at least one record.",
                }),
              ]),
        ),
      ),
    );
  });
  return csvOutputFile(
    fileName,
    Stream.make([...headers, ...metadata]).pipe(Stream.concat(rows)),
    options,
  );
}

/**
 * Write typed record sources once, opening each factory in catalog order.
 * Declare the mode and metadata before export. Discard partial output on error.
 */
export function writeOneRosterCsvFullPackageZipFromRecordStreams(
  tables: OneRosterCsvRecordStreams,
  options: OneRosterCsvWriteOptions & { readonly source?: OneRosterManifestSource } = {},
): OneRosterCsvZipOutput {
  return exportZip(() => {
    const diagnostics: OneRosterCsvPackageWriteDiagnostic[] = [];
    const modes = createAbsentManifestFileModes();
    const files: OutputFile[] = [];
    for (const key of Object.keys(tables)) {
      if (!isOneRosterCsvDataFileName(key))
        diagnostics.push(
          packageWriteDiagnostic({
            code: "write.zip_unknown_file",
            message: "Record streams must use canonical OneRoster CSV data filenames.",
          }),
        );
    }
    for (const fileName of oneRosterCsvDataFileNames) {
      const table = tables[fileName];
      if (!table) continue;
      const metadata = (table.metadataHeaders ?? []).toSorted();
      if (
        metadata.some(
          (name, i) =>
            !isOneRosterMetadataHeader(name) || name === metadata[i - 1] || /[\r\n]/u.test(name),
        )
      ) {
        diagnostics.push(
          packageWriteDiagnostic({
            fileName,
            code: "write.invalid_metadata_header",
            message: "Declare unique metadata.* columns without line breaks.",
          }),
        );
        continue;
      }
      modes[fileName] = table.mode;
      files.push(recordFile(fileName, table, metadata, options));
    }
    if (diagnostics.length) return err(diagnostics);
    const manifest = csvOutputFile(
      "manifest.csv",
      Stream.fromIterable(oneRosterManifestRows(modes, options.source)),
      options,
    );
    return ok([manifest, ...files]);
  });
}

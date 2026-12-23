import * as Stream from "effect/Stream";
import type { CsvSource } from "./csv-stream.js";
import { csvRows } from "./csv-row-stream.js";
import {
  packageDiagnosticFromCsv,
  type OneRosterCsvPackageDiagnostic,
} from "./one-roster-csv-package-diagnostic.js";
import { validateOneRosterCsvRecordHeader } from "./one-roster-csv-record-header.js";
import {
  recordDecoder,
  type OneRosterCsvRecordByFileName,
  type OneRosterCsvSerializableFileName,
} from "./one-roster-csv-record-projection.js";
import { oneRosterCsvTableHeaders } from "./one-roster-csv-schema.js";
import {
  emptyTableDiagnostic,
  tableRowNormalizer,
  validateTableHeader,
  type CsvTableHeader,
  type OneRosterSuppliedFileMode,
} from "./one-roster-csv-table.js";
import { err, ok, type Result } from "./result.js";

type Diagnostics = readonly OneRosterCsvPackageDiagnostic[];

/**
 * Decode one CSV data file using its manifest mode. Invalid data rows yield diagnostics
 * and reading continues. Header, syntax and source failures end the stream.
 * Cross-file validation requires a complete package.
 */
export function streamOneRosterCsvRecords<K extends OneRosterCsvSerializableFileName>(
  fileName: K,
  manifestMode: OneRosterSuppliedFileMode,
  source: CsvSource,
): AsyncIterable<Result<OneRosterCsvRecordByFileName[K], Diagnostics>> {
  type RecordResult = Result<OneRosterCsvRecordByFileName[K], Diagnostics>;
  const parse = recordDecoder(fileName);
  const records = Stream.suspend(() => {
    let table: (CsvTableHeader & { normalize: ReturnType<typeof tableRowNormalizer> }) | undefined;
    let metadataHeaders: readonly string[] = [];
    let rowNumber = 0;
    return csvRows(source, { fileName }).pipe(
      Stream.concat(Stream.make(undefined)),
      Stream.flatMap((input): Stream.Stream<RecordResult, Diagnostics> => {
        if (input === undefined) {
          return rowNumber < 2
            ? Stream.fail([emptyTableDiagnostic(fileName, table !== undefined)])
            : Stream.empty;
        }
        if (input._tag === "err") return Stream.fail([packageDiagnosticFromCsv(input.error)]);
        rowNumber++;
        const diagnostics: OneRosterCsvPackageDiagnostic[] = [];
        if (table === undefined) {
          const header = input.value;
          validateTableHeader(header, fileName, diagnostics);
          if (diagnostics.length > 0) return Stream.fail(diagnostics);
          table = {
            fileName,
            manifestMode,
            header,
            normalize: tableRowNormalizer(fileName, header),
          };
          const metadata = validateOneRosterCsvRecordHeader(
            table,
            oneRosterCsvTableHeaders[fileName],
            diagnostics,
          );
          if (metadata === undefined) return Stream.fail(diagnostics);
          metadataHeaders = metadata;
          return Stream.empty;
        }
        const row = table.normalize(input.value, rowNumber);
        if (row._tag === "err") return Stream.make(err([row.error]));
        const record = parse({ table, row: row.value, metadataHeaders, diagnostics });
        return Stream.make(record === undefined ? err(diagnostics) : ok(record));
      }),
      Stream.catch((errors) => Stream.make(err(errors))),
    );
  });
  return Stream.toAsyncIterable(records);
}

import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import { createCsvScanner } from "./csv-row-stream.js";
import { zipPieces, type ZipPiece } from "./zip-pieces.js";
import type { ZipSource } from "./zip-stream.js";
import {
  isOneRosterCsvFileName,
  oneRosterCsvDataFileNames,
  type OneRosterCsvDataFileName,
} from "./one-roster-csv-file.js";
import {
  parseOneRosterManifestDocument,
  type OneRosterManifest,
} from "./one-roster-csv-manifest.js";
import {
  emptyTableDiagnostic,
  validateTableHeader,
  tableRowNormalizer,
  type CsvTableHeader,
  type OneRosterCsvTableRow,
} from "./one-roster-csv-table.js";
import {
  missingManifestDiagnostic,
  unknownFileDiagnostic,
  manifestTableMismatch,
} from "./one-roster-csv-read.js";
import type { OneRosterCsvPackage, OneRosterCsvPackageOptions } from "./one-roster-csv-package.js";
import {
  packageDiagnosticFromCsv,
  packageDiagnosticFromZip,
  type OneRosterCsvPackageDiagnostic,
} from "./one-roster-csv-package-diagnostic.js";
import type { OneRosterCsvPackagePart } from "./one-roster-csv-zip-stream.js";

type Diagnostic = OneRosterCsvPackageDiagnostic;
type Diagnostics = readonly Diagnostic[];
type Name = OneRosterCsvDataFileName;
type Cells = readonly string[];
type ManifestPart = Extract<OneRosterCsvPackagePart, { _tag: "manifest" }>;
/** Streaming table boundaries, individual checked rows and optional early structural errors. */
export type PackageRowEvent =
  | ManifestPart
  | { readonly _tag: "header"; readonly table: CsvTableHeader }
  | { readonly _tag: "row"; readonly row: OneRosterCsvTableRow }
  | { readonly _tag: "end"; readonly name: Name; readonly valid: boolean }
  | { readonly _tag: "issue"; readonly diagnostic: Diagnostic };

function* scanPiece(scanner: ReturnType<typeof createCsvScanner>, piece: ZipPiece) {
  for (const row of scanner.scan(piece.bytes)) {
    yield row;
    if (row._tag === "err") return;
  }
  if (piece.final) yield* scanner.scan(undefined);
}

function tableReader(
  name: Name,
  manifest: OneRosterManifest,
  report: (name: Name, errors: Diagnostics, replace?: boolean) => Iterable<PackageRowEvent>,
) {
  const mode = manifest.fileModes[name];
  const mismatch = manifestTableMismatch(name, manifest, true);
  let normalize: ReturnType<typeof tableRowNormalizer> | undefined;
  let number = 0;
  let valid = true;
  function row(cells: Cells): PackageRowEvent | Iterable<PackageRowEvent> | undefined {
    if (mode === "absent") return undefined;
    number++;
    if (!normalize) {
      const header = cells;
      normalize = tableRowNormalizer(name, header);
      const errors: Diagnostic[] = [];
      validateTableHeader(header, name, errors);
      if (errors.length) {
        valid = false;
        return report(name, errors);
      }
      return { _tag: "header", table: { fileName: name, manifestMode: mode, header } };
    }
    const parsed = normalize(cells, number);
    if (parsed._tag === "err") {
      valid = false;
      return report(name, [parsed.error]);
    }
    return valid ? { _tag: "row", row: parsed.value } : undefined;
  }
  function* end(error: Diagnostic | undefined): Generator<PackageRowEvent> {
    const failure =
      mismatch ??
      error ??
      (number < 2 ? emptyTableDiagnostic(name, normalize !== undefined) : undefined);
    if (failure) yield* report(name, [failure], !!error);
    yield { _tag: "end", name, valid: valid && !failure };
  }
  return { row, end };
}

/** Tokenize once. Only the manifest and files preceding it need to retain unprocessed cells. */
export function packageRows(
  source: ZipSource,
  options: OneRosterCsvPackageOptions,
  { earlyErrors = false, eventLimit = 64 }: { earlyErrors?: boolean; eventLimit?: number } = {},
): Stream.Stream<PackageRowEvent, Diagnostics> {
  return Stream.suspend(() => {
    let manifest: OneRosterManifest | undefined;
    let manifestErrors: Diagnostics | undefined;
    const waiting = new Map<Name, { rows: Cells[]; error: Diagnostic | undefined }>();
    const seen = new Set<Name>();
    const unknown: Diagnostic[] = [];
    const errors = new Map<Name, Diagnostic[]>();
    function* report(name: Name, issues: Diagnostics, replace = false): Generator<PackageRowEvent> {
      if (earlyErrors) {
        for (const diagnostic of issues) yield { _tag: "issue", diagnostic };
        return;
      }
      const list = replace ? [] : (errors.get(name) ?? []);
      for (const issue of issues) list.push(issue);
      errors.set(name, list);
    }
    function open(path: string) {
      const scanner = createCsvScanner({ fileName: path });
      const buffered: Cells[] = [];
      let error: Diagnostic | undefined;
      const reader =
        manifest && isOneRosterCsvFileName(path) && path !== "manifest.csv"
          ? tableReader(path, manifest, report)
          : undefined;
      return function* read(piece: ZipPiece): Generator<PackageRowEvent> {
        if (!isOneRosterCsvFileName(path)) {
          if (piece.final) unknown.push(unknownFileDiagnostic(path));
          return;
        }
        if (manifestErrors) return;
        if (!error) {
          for (const input of scanPiece(scanner, piece)) {
            if (input._tag === "err") {
              error = packageDiagnosticFromCsv(input.error);
              buffered.length = 0;
              break;
            }
            if (!reader) buffered.push(input.value);
            else {
              const event = reader.row(input.value);
              if (event === undefined) continue;
              if ("_tag" in event) yield event;
              else yield* event;
            }
          }
        }
        if (!piece.final) return;
        if (path !== "manifest.csv") {
          seen.add(path);
          if (reader) yield* reader.end(error);
          else waiting.set(path, { rows: buffered, error });
          return;
        }
        const parsed = error
          ? undefined
          : parseOneRosterManifestDocument({ rows: buffered }, options.oneRosterVersion ?? "1.2");
        if (parsed?._tag === "ok") {
          manifest = parsed.value;
          yield { _tag: "manifest", manifest };
          for (const [name, file] of waiting) {
            const late = tableReader(name, manifest, report);
            for (const cells of file.rows) {
              const event = late.row(cells);
              if (event === undefined) continue;
              if ("_tag" in event) yield event;
              else yield* event;
            }
            yield* late.end(file.error);
            waiting.delete(name);
          }
        } else {
          manifestErrors = error ? [error] : parsed?.error;
          waiting.clear();
        }
      };
    }
    let read: ReturnType<typeof open> | undefined;
    const end = Stream.suspend(() => {
      if (!manifest)
        return Stream.fail([...unknown, ...(manifestErrors ?? [missingManifestDiagnostic()])]);
      const diagnostics = [...unknown];
      for (const name of oneRosterCsvDataFileNames) {
        if (!seen.has(name)) {
          const missing = manifestTableMismatch(name, manifest, false);
          if (missing) diagnostics.push(missing);
        }
        for (const error of errors.get(name) ?? []) diagnostics.push(error);
      }
      return diagnostics.length ? Stream.fail(diagnostics) : Stream.empty;
    });
    return zipPieces(source, options.zip ?? {}).pipe(
      Stream.mapError((error) => [packageDiagnosticFromZip(error)]),
      Stream.flatMap((piece) => {
        read ??= open(piece.path);
        const events = read(piece);
        if (piece.final) read = undefined;
        return Stream.fromIteratorSucceed(events, eventLimit);
      }),
      Stream.concat(end),
    );
  });
}

/** Collect complete tables only for consumers requesting raw package parts. */
export function packageParts(
  source: ZipSource,
  options: OneRosterCsvPackageOptions,
): Stream.Stream<OneRosterCsvPackagePart, Diagnostics> {
  return Stream.suspend(() => {
    let table: CsvTableHeader | undefined;
    let rows: OneRosterCsvTableRow[] = [];
    return packageRows(source, options).pipe(
      Stream.map((event): OneRosterCsvPackagePart | undefined => {
        if (event._tag === "manifest") return event;
        if (event._tag === "header") table = event.table;
        if (event._tag === "row") rows.push(event.row);
        if (event._tag === "end") {
          const value = table && event.valid ? { ...table, rows } : undefined;
          table = undefined;
          rows = [];
          if (value) return { _tag: "table", table: value };
        }
        return undefined;
      }),
      Stream.filter((part) => part !== undefined),
    );
  });
}

/** Materialize the package only for consumers requiring complete cross-file indexes. */
export function readZipStream(
  source: ZipSource,
  options: OneRosterCsvPackageOptions,
): Effect.Effect<OneRosterCsvPackage, Diagnostics> {
  return Effect.gen(function* () {
    const parts = yield* Stream.runCollect(packageParts(source, options));
    const first = parts[0];
    if (first?._tag !== "manifest") return yield* Effect.fail([missingManifestDiagnostic()]);
    const tables = parts.flatMap((part) => (part._tag === "table" ? [part.table] : []));
    tables.sort(
      (a, b) =>
        oneRosterCsvDataFileNames.indexOf(a.fileName) -
        oneRosterCsvDataFileNames.indexOf(b.fileName),
    );
    return { manifest: first.manifest, tables };
  });
}

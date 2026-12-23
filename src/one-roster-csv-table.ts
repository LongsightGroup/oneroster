import { parseCsvBytes, type CsvDocument } from "./csv.js";
import type { OneRosterCsvDataFileName } from "./one-roster-csv-file.js";
import {
  packageDiagnostic,
  packageDiagnosticFromCsv,
  type OneRosterCsvPackageDiagnostic,
} from "./one-roster-csv-package-diagnostic.js";
import type { OneRosterManifestFileMode } from "./one-roster-csv-manifest.js";
import { err, ok, type Result } from "./result.js";

/** Manifest mode for a data file that must be supplied in the package. */
export type OneRosterSuppliedFileMode = Exclude<OneRosterManifestFileMode, "absent">;

/** Normalized row in a raw OneRoster CSV data table. */
export type OneRosterCsvTableRow = {
  readonly rowNumber: number;
  readonly values: ReadonlyArray<string>;
  readonly valuesByHeader: Readonly<Record<string, string>>;
};

/** Shared table information available as soon as the header has been read. */
export type CsvTableHeader = {
  readonly fileName: OneRosterCsvDataFileName;
  readonly manifestMode: OneRosterSuppliedFileMode;
  readonly header: ReadonlyArray<string>;
};

/** Normalized raw OneRoster CSV data table before typed row-record parsing. */
export type OneRosterCsvTable = CsvTableHeader & {
  readonly rows: ReadonlyArray<OneRosterCsvTableRow>;
};

/** Parse a manifest-required OneRoster CSV data file into a normalized table. */
export function parseOneRosterCsvTable(
  bytes: Uint8Array,
  fileName: OneRosterCsvDataFileName,
  manifestMode: OneRosterSuppliedFileMode,
): Result<OneRosterCsvTable, readonly OneRosterCsvPackageDiagnostic[]> {
  const csv = parseCsvBytes(bytes, { fileName });

  if (csv._tag === "err") {
    return err([packageDiagnosticFromCsv(csv.error)]);
  }

  const data = normalizeTableData(csv.value, fileName);
  return data._tag === "err" ? data : ok({ ...data.value, manifestMode });
}

/** Normalize table contents independently of where the manifest occurs in a ZIP. */
export function normalizeTableData(
  document: CsvDocument,
  fileName: OneRosterCsvDataFileName,
): Result<Omit<OneRosterCsvTable, "manifestMode">, readonly OneRosterCsvPackageDiagnostic[]> {
  const diagnostics: OneRosterCsvPackageDiagnostic[] = [];
  const header = document.rows[0];

  if (header === undefined) return err([emptyTableDiagnostic(fileName, false)]);
  validateTableHeader(header, fileName, diagnostics);
  if (document.rows.length <= 1) diagnostics.push(emptyTableDiagnostic(fileName, true));

  const rows: OneRosterCsvTableRow[] = [];
  const normalize = tableRowNormalizer(fileName, header);

  for (let rowIndex = 1; rowIndex < document.rows.length; rowIndex += 1) {
    const row = document.rows[rowIndex];

    if (row === undefined) {
      continue;
    }

    const normalized = normalize(row, rowIndex + 1);
    if (normalized._tag === "err") diagnostics.push(normalized.error);
    else rows.push(normalized.value);
  }

  if (diagnostics.length > 0) {
    return err(diagnostics);
  }

  return ok({
    fileName,
    header,
    rows,
  });
}

/** Distinguish an empty file from one with only column names. */
export function emptyTableDiagnostic(
  fileName: OneRosterCsvDataFileName,
  hasHeader: boolean,
): OneRosterCsvPackageDiagnostic {
  return hasHeader
    ? packageDiagnostic({
        code: "table.missing_data_rows",
        message: "OneRoster CSV data files must contain at least one data row.",
        fileName,
      })
    : packageDiagnostic({
        code: "table.missing_header",
        message: "OneRoster CSV data files must include a header row.",
        fileName,
        rowNumber: 1,
      });
}

/** Check the raw header before assigning names to cells. */
export function validateTableHeader(
  header: readonly string[],
  fileName: OneRosterCsvDataFileName,
  diagnostics: OneRosterCsvPackageDiagnostic[],
): void {
  const seenHeaders = new Set<string>();

  for (const headerName of header) {
    if (headerName === "") {
      diagnostics.push(
        packageDiagnostic({
          code: "table.empty_header_name",
          message: "OneRoster CSV header names must not be empty.",
          fileName,
          rowNumber: 1,
          field: headerName,
        }),
      );
      continue;
    }

    if (seenHeaders.has(headerName)) {
      diagnostics.push(
        packageDiagnostic({
          code: "table.duplicate_header",
          message: "OneRoster CSV header names must be unique within a file.",
          fileName,
          rowNumber: 1,
          field: headerName,
        }),
      );
      continue;
    }

    seenHeaders.add(headerName);
  }
}

/** Prepare the header layout once, retaining independent cell maps for every row. */
export function tableRowNormalizer(fileName: OneRosterCsvDataFileName, header: readonly string[]) {
  const shape = Object.fromEntries(header.map((name) => [name, ""]));
  return (
    values: readonly string[],
    rowNumber: number,
  ): Result<OneRosterCsvTableRow, OneRosterCsvPackageDiagnostic> => {
    if (values.length !== header.length)
      return err(
        packageDiagnostic({
          code: "table.row_width_mismatch",
          message: "OneRoster CSV data rows must contain the same number of cells as the header.",
          fileName,
          rowNumber,
          expected: header.length,
          actual: values.length,
        }),
      );
    const valuesByHeader = { ...shape };

    for (let index = 0; index < header.length; index += 1) {
      const headerName = header[index];
      const value = values[index];

      if (headerName === undefined || value === undefined) {
        throw new Error("OneRoster CSV table row width invariant violated after validation.");
      }

      valuesByHeader[headerName] = value;
    }

    return ok({ rowNumber, values, valuesByHeader });
  };
}

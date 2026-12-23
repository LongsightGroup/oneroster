import { runSyncResult } from "./effect-result.js";
import { readPackageEntries, readPackageZip } from "./one-roster-csv-read.js";
import type { OneRosterManifest } from "./one-roster-csv-manifest.js";
import type { OneRosterCsvPackageDiagnostic } from "./one-roster-csv-package-diagnostic.js";
import type { OneRosterCsvTable } from "./one-roster-csv-table.js";
import type { Result } from "./result.js";
import type { ZipEntry, ZipReadOptions } from "./zip.js";

const textEncoder = new TextEncoder();

/** Convert root-level OneRoster CSV package files into ZIP entries. String values are encoded as UTF-8. */
export function oneRosterCsvFilesToZipEntries(
  files: Readonly<Record<string, string | Uint8Array>>,
): readonly ZipEntry[] {
  return Object.entries(files).map(([path, value]) => ({
    path,
    bytes: typeof value === "string" ? textEncoder.encode(value) : value,
  }));
}

/** Parsed OneRoster CSV package with a strict manifest and normalized raw data tables. */
export type OneRosterCsvPackage = {
  readonly manifest: OneRosterManifest;
  readonly tables: ReadonlyArray<OneRosterCsvTable>;
};

/** Options for parsing already-extracted OneRoster CSV package entries. */
export type OneRosterCsvPackageEntriesOptions = {
  readonly oneRosterVersion?: "1.2";
};

/** Options for parsing OneRoster CSV ZIP packages. */
export type OneRosterCsvPackageOptions = OneRosterCsvPackageEntriesOptions & {
  readonly zip?: ZipReadOptions;
};

/** Parse a OneRoster CSV ZIP archive into a strict manifest and normalized raw tables. */
export function parseOneRosterCsvZip(
  bytes: Uint8Array,
  options: OneRosterCsvPackageOptions = {},
): Result<OneRosterCsvPackage, readonly OneRosterCsvPackageDiagnostic[]> {
  return runSyncResult(readPackageZip(bytes, options));
}

/** Parse already-extracted root-level ZIP entries into a strict OneRoster CSV package. */
export function parseOneRosterCsvPackageEntries(
  entries: readonly ZipEntry[],
  options: OneRosterCsvPackageEntriesOptions = {},
): Result<OneRosterCsvPackage, readonly OneRosterCsvPackageDiagnostic[]> {
  return runSyncResult(readPackageEntries(entries, options));
}

export type {
  OneRosterCsvPackageDiagnostic,
  OneRosterCsvPackageDiagnosticCode,
} from "./one-roster-csv-package-diagnostic.js";
export type {
  OneRosterManifest,
  OneRosterManifestFileMode,
  OneRosterManifestFileModes,
  OneRosterManifestSource,
} from "./one-roster-csv-manifest.js";
export type {
  OneRosterCsvTable,
  OneRosterCsvTableRow,
  OneRosterSuppliedFileMode,
} from "./one-roster-csv-table.js";

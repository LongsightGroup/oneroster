import * as Stream from "effect/Stream";
import { csvOutputFile } from "./csv-output-file.js";
import { fromResult } from "./effect-result.js";
import { oneRosterCsvDataFileNames, type OneRosterCsvFileName } from "./one-roster-csv-file.js";
import type { OneRosterCsvFullPackage } from "./one-roster-csv-full.js";
import {
  recordPackages,
  type OneRosterCsvFullPackageRecordCollections,
  type OneRosterCsvFullPackageRecordWriteOptions,
} from "./one-roster-csv-full-writer.js";
import { planGradebookTables } from "./one-roster-csv-gradebook-tables.js";
import type { OneRosterCsvGradebookPackage } from "./one-roster-csv-gradebook-types.js";
import {
  oneRosterManifestRows,
  type OneRosterManifestFileModes,
  type OneRosterManifestSource,
} from "./one-roster-csv-manifest.js";
import type { OneRosterCsvPackage } from "./one-roster-csv-package.js";
import {
  buildManifestFileModesFromTables,
  rawTableRows,
  validateWritableTablesAgainstManifest,
  type OneRosterCsvPackageWriteDiagnostic,
  type OneRosterCsvWriteOptions,
} from "./one-roster-csv-package-writer.js";
import type { CsvTablePlan } from "./one-roster-csv-record-tables.js";
import { planResourcesTables } from "./one-roster-csv-resources-tables.js";
import type { OneRosterCsvResourcesPackage } from "./one-roster-csv-resources-types.js";
import { planRosteringTables } from "./one-roster-csv-rostering-tables.js";
import type { OneRosterCsvRosteringPackage } from "./one-roster-csv-rostering-types.js";
import { err, ok, type Result } from "./result.js";
import { exportZip, type OutputFile } from "./zip-compressor.js";
import type { OneRosterCsvZipOutput } from "./zip-write-stream.js";

type Diagnostic = OneRosterCsvPackageWriteDiagnostic;

function* checkedRows(rows: readonly (readonly string[])[]) {
  for (const row of rows) yield ok(row);
}

function csvFile(
  path: OneRosterCsvFileName,
  rows: CsvTablePlan["rows"],
  options: OneRosterCsvWriteOptions,
): OutputFile {
  return csvOutputFile(
    path,
    Stream.fromIteratorSucceed(rows(), 1).pipe(
      Stream.mapEffect(fromResult),
      Stream.mapError((error) => [error]),
    ),
    options,
  );
}

function packageFiles(
  plans: readonly CsvTablePlan[],
  modes: OneRosterManifestFileModes,
  source: OneRosterManifestSource | undefined,
  options: OneRosterCsvWriteOptions,
): Result<readonly OutputFile[], readonly Diagnostic[]> {
  const tables = new Map(plans.map((plan) => [plan.fileName, plan]));
  const diagnostics: Diagnostic[] = [];
  validateWritableTablesAgainstManifest(modes, tables, diagnostics);
  if (diagnostics.length) return err(diagnostics);
  const files = [
    csvFile("manifest.csv", () => checkedRows(oneRosterManifestRows(modes, source)), options),
  ];
  for (const name of oneRosterCsvDataFileNames) {
    const table = tables.get(name);
    if (table) files.push(csvFile(name, table.rows, options));
  }
  return ok(files);
}

/** Export normalized CSV tables with the original manifest modes and source. */
export function writeOneRosterCsvPackageZipStream(
  pkg: OneRosterCsvPackage,
  options: OneRosterCsvWriteOptions = {},
): OneRosterCsvZipOutput {
  return exportZip(() => {
    return packageFiles(
      pkg.tables.map((table) => ({
        fileName: table.fileName,
        manifestMode: table.manifestMode,
        rows: () => rawTableRows(table),
      })),
      pkg.manifest.fileModes,
      pkg.manifest.source,
      options,
    );
  });
}

function typedZip(
  pkg: Pick<OneRosterCsvFullPackage, "rosteringPackage"> & Partial<OneRosterCsvFullPackage>,
  options: OneRosterCsvFullPackageRecordWriteOptions,
): OneRosterCsvZipOutput {
  return exportZip(() => {
    const diagnostics: Diagnostic[] = [];
    const tables = [
      ...planRosteringTables(pkg.rosteringPackage, diagnostics),
      ...(pkg.gradebookPackage ? planGradebookTables(pkg.gradebookPackage, diagnostics) : []),
      ...(pkg.resourcesPackage ? planResourcesTables(pkg.resourcesPackage, diagnostics) : []),
    ];
    if (diagnostics.length) return err(diagnostics);
    return packageFiles(
      tables,
      buildManifestFileModesFromTables(tables, options.fileModes),
      pkg.rosteringPackage.manifest.source,
      options,
    );
  });
}

/** Encode typed records in catalog order, including optional manifest overrides. */
export function writeOneRosterCsvFullPackageZipFromRecordsStream(
  records: OneRosterCsvFullPackageRecordCollections,
  options: OneRosterCsvFullPackageRecordWriteOptions = {},
): OneRosterCsvZipOutput {
  return typedZip(recordPackages(records, options.source), options);
}

/** Stream all typed OneRoster CSV profiles into one ZIP archive. */
export function writeOneRosterCsvFullZipStream(
  pkg: OneRosterCsvFullPackage,
  options: OneRosterCsvWriteOptions = {},
): OneRosterCsvZipOutput {
  return typedZip(pkg, options);
}

/** Stream a typed rostering package into ZIP chunks. */
export function writeOneRosterCsvRosteringZipStream(
  pkg: OneRosterCsvRosteringPackage,
  options: OneRosterCsvWriteOptions = {},
): OneRosterCsvZipOutput {
  return typedZip({ rosteringPackage: pkg }, options);
}

/** Stream a typed gradebook package and its rostering data into ZIP chunks. */
export function writeOneRosterCsvGradebookZipStream(
  pkg: OneRosterCsvGradebookPackage,
  options: OneRosterCsvWriteOptions = {},
): OneRosterCsvZipOutput {
  return typedZip({ rosteringPackage: pkg.rosteringPackage, gradebookPackage: pkg }, options);
}

/** Stream a typed resources package and its rostering data into ZIP chunks. */
export function writeOneRosterCsvResourcesZipStream(
  pkg: OneRosterCsvResourcesPackage,
  options: OneRosterCsvWriteOptions = {},
): OneRosterCsvZipOutput {
  return typedZip({ rosteringPackage: pkg.rosteringPackage, resourcesPackage: pkg }, options);
}

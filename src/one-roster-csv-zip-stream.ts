import * as Stream from "effect/Stream";
import { runPromiseResult } from "./effect-result.js";
import { err, ok, type Result } from "./result.js";
import type { ZipSource } from "./zip-stream.js";
import type { OneRosterCsvPackage, OneRosterCsvPackageOptions } from "./one-roster-csv-package.js";
import type { OneRosterCsvPackageDiagnostic } from "./one-roster-csv-package-diagnostic.js";
import type { OneRosterManifest } from "./one-roster-csv-manifest.js";
import type { OneRosterCsvTable } from "./one-roster-csv-table.js";
import { packageParts, readZipStream } from "./one-roster-csv-package-stream.js";

/** A manifest or a normalized data table from a streaming ZIP package. */
export type OneRosterCsvPackagePart =
  | { readonly _tag: "manifest"; readonly manifest: OneRosterManifest }
  | { readonly _tag: "table"; readonly table: OneRosterCsvTable };

/** Yield the manifest first, then complete tables in archive order. A terminal error invalidates earlier parts. */
export function streamOneRosterCsvZip(
  source: ZipSource,
  options: OneRosterCsvPackageOptions = {},
): AsyncIterable<Result<OneRosterCsvPackagePart, readonly OneRosterCsvPackageDiagnostic[]>> {
  return Stream.toAsyncIterable(
    packageParts(source, options).pipe(
      Stream.map((part) => ok(part)),
      Stream.catch((errors) => Stream.make(err(errors))),
    ),
  );
}

/** Collect a normalized package in catalog order after ZIP and manifest validation. */
export function parseOneRosterCsvZipStream(
  source: ZipSource,
  options: OneRosterCsvPackageOptions = {},
): Promise<Result<OneRosterCsvPackage, readonly OneRosterCsvPackageDiagnostic[]>> {
  return runPromiseResult(readZipStream(source, options));
}

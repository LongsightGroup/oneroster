import * as Effect from "effect/Effect";
import type { Result } from "./result.js";
import { fromResult, runSyncResult } from "./effect-result.js";
import type {
  OneRosterCsvPackage,
  OneRosterCsvPackageEntriesOptions,
  OneRosterCsvPackageOptions,
} from "./one-roster-csv-package.js";
import {
  isOneRosterCsvFileName,
  oneRosterCsvDataFileNames,
  type OneRosterCsvFileName,
  type OneRosterCsvDataFileName,
} from "./one-roster-csv-file.js";
import {
  manifestPropertyNameForDataFileName,
  parseOneRosterManifestCsv,
  type OneRosterManifest,
} from "./one-roster-csv-manifest.js";
import {
  packageDiagnostic,
  packageDiagnosticFromZip,
  type OneRosterCsvPackageDiagnostic,
} from "./one-roster-csv-package-diagnostic.js";
import {
  parseOneRosterCsvTable,
  type OneRosterCsvTable,
  type OneRosterSuppliedFileMode,
} from "./one-roster-csv-table.js";

import { readZipEntries, type ZipEntry } from "./zip.js";

type Diagnostics = readonly OneRosterCsvPackageDiagnostic[];

type ProfileParser<A> = (pkg: OneRosterCsvPackage) => Result<A, Diagnostics>;

/** Decode profile rows only after the complete raw package has passed structural checks. */
export function readProfile<A>(
  read: Effect.Effect<OneRosterCsvPackage, Diagnostics>,
  parse: ProfileParser<A>,
): Effect.Effect<A, Diagnostics> {
  return Effect.flatMap(read, (pkg) => fromResult(parse(pkg)));
}

/** Build indexes and validate relationships only for a successfully parsed profile. */
export function readValidatedProfile<A, B>(
  read: Effect.Effect<OneRosterCsvPackage, Diagnostics>,
  parse: ProfileParser<A>,
  validate: (value: A) => Effect.Effect<B, Diagnostics>,
): Result<B, Diagnostics> {
  return runSyncResult(Effect.flatMap(readProfile(read, parse), validate));
}

/** Check the ZIP boundary before reading the manifest or data tables. */
export function readPackageZip(
  bytes: Uint8Array,
  options: OneRosterCsvPackageOptions,
): Effect.Effect<OneRosterCsvPackage, Diagnostics> {
  return Effect.gen(function* () {
    const entries = yield* fromResult(readZipEntries(bytes, options.zip)).pipe(
      Effect.mapError((error) => [packageDiagnosticFromZip(error)]),
    );
    return yield* readPackageEntries(entries, options);
  });
}

/** Collect independent file errors in catalog order after a successful manifest parse. */
export function readPackageEntries(
  entries: readonly ZipEntry[],
  options: OneRosterCsvPackageEntriesOptions,
): Effect.Effect<OneRosterCsvPackage, Diagnostics> {
  return Effect.gen(function* () {
    const expectedOneRosterVersion = options.oneRosterVersion ?? "1.2";
    const diagnostics: OneRosterCsvPackageDiagnostic[] = [];
    const entriesByFileName = new Map<OneRosterCsvFileName, ZipEntry>();

    for (const entry of entries) {
      if (!isOneRosterCsvFileName(entry.path)) {
        diagnostics.push(unknownFileDiagnostic(entry.path));
        continue;
      }

      if (entriesByFileName.has(entry.path)) {
        diagnostics.push(
          packageDiagnostic({
            code: "package.duplicate_file",
            message: "ZIP package contains the same OneRoster CSV file more than once.",
            fileName: entry.path,
          }),
        );
        continue;
      }

      entriesByFileName.set(entry.path, entry);
    }

    const manifestEntry = entriesByFileName.get("manifest.csv");

    if (manifestEntry === undefined) {
      diagnostics.push(missingManifestDiagnostic());
      return yield* Effect.fail(diagnostics);
    }

    const manifest = yield* fromResult(
      parseOneRosterManifestCsv(manifestEntry.bytes, expectedOneRosterVersion),
    ).pipe(Effect.mapError((errors) => [...diagnostics, ...errors]));
    const [tables, errors] = yield* Effect.partition(oneRosterCsvDataFileNames, (fileName) => {
      const entry = entriesByFileName.get(fileName);
      return readManifestTable(
        fileName,
        manifest,
        entry === undefined
          ? undefined
          : (mode) => parseOneRosterCsvTable(entry.bytes, fileName, mode),
      );
    });
    if (diagnostics.length || errors.length)
      return yield* Effect.fail([...diagnostics, ...errors.flat()]);
    return { manifest, tables: tables.filter((table) => table !== undefined) };
  });
}

/** Enforce the manifest mode before accepting a table from either ZIP reader. */
export function readManifestTable(
  fileName: OneRosterCsvDataFileName,
  manifest: OneRosterManifest,
  read: ((mode: OneRosterSuppliedFileMode) => Result<OneRosterCsvTable, Diagnostics>) | undefined,
): Effect.Effect<OneRosterCsvTable | undefined, Diagnostics> {
  const failure = manifestTableMismatch(fileName, manifest, read !== undefined);
  if (failure) return Effect.fail([failure]);
  const mode = manifest.fileModes[fileName];
  if (mode === "absent" || !read) return Effect.succeed(undefined);
  return fromResult(read(mode));
}

/** Compare archive presence with the supplied file mode before decoding rows. */
export function manifestTableMismatch(
  fileName: OneRosterCsvDataFileName,
  manifest: OneRosterManifest,
  present: boolean,
) {
  const mode = manifest.fileModes[fileName];
  if (present === (mode !== "absent")) return undefined;
  const unexpected = present;
  return packageDiagnostic({
    code: unexpected ? "manifest.file_unexpected" : "manifest.file_missing",
    message: unexpected
      ? "Manifest marks a OneRoster CSV file as absent, but the ZIP package supplies it."
      : "Manifest requires a OneRoster CSV file that is missing from the ZIP package.",
    fileName,
    propertyName: manifestPropertyNameForDataFileName(fileName),
    expected: mode,
    actual: unexpected ? "present" : "absent",
  });
}

/** Shared diagnostic for package.unknown_file. */
export function unknownFileDiagnostic(path: string): OneRosterCsvPackageDiagnostic {
  return packageDiagnostic({
    code: "package.unknown_file",
    message: "ZIP package contains a file outside the OneRoster CSV 1.2 catalog.",
    entryName: path,
  });
}

/** Shared diagnostic for package.missing_manifest. */
export function missingManifestDiagnostic(): OneRosterCsvPackageDiagnostic {
  return packageDiagnostic({
    code: "package.missing_manifest",
    message: "OneRoster CSV 1.2 packages must include manifest.csv.",
    fileName: "manifest.csv",
  });
}

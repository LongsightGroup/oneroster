import * as Effect from "effect/Effect";
import { runSyncResult } from "./effect-result.js";
import { readPackageZip, readValidatedProfile } from "./one-roster-csv-read.js";
import { parseOneRosterCsvRosteringPackage } from "./one-roster-csv-rostering.js";
import type { OneRosterCsvPackageOptions } from "./one-roster-csv-package.js";
import type { OneRosterCsvPackageDiagnostic } from "./one-roster-csv-package-diagnostic.js";
import type {
  OneRosterCsvRosteringPackage,
  OneRosterCsvRosteringReferenceIndexes,
} from "./one-roster-csv-rostering-types.js";
import type { Result } from "./result.js";
import { collectOneRosterCsvRosteringValidation } from "./one-roster-csv-rostering-references.js";
import type { OneRosterCsvReferenceValidationOptions } from "./one-roster-csv-reference-options.js";

export type { OneRosterCsvRosteringReferenceIndexes } from "./one-roster-csv-rostering-types.js";
export type {
  OneRosterCsvReferenceValidationMode,
  OneRosterCsvReferenceValidationOptions,
  OneRosterCsvReferenceValidationOptions as OneRosterCsvRosteringValidationOptions,
} from "./one-roster-csv-reference-options.js";

/** OneRoster CSV rostering package that has passed duplicate and reference validation. */
export type OneRosterCsvValidatedRosteringPackage = {
  readonly rosteringPackage: OneRosterCsvRosteringPackage;
  readonly indexes: OneRosterCsvRosteringReferenceIndexes;
};

/** Accumulated rostering validation state, including indexes even when diagnostics exist. */
export type OneRosterCsvRosteringValidationState = {
  readonly indexes: OneRosterCsvRosteringReferenceIndexes;
  readonly diagnostics: readonly OneRosterCsvPackageDiagnostic[];
};

/** Parse a OneRoster CSV ZIP archive and validate core rostering references. */
export function parseAndValidateOneRosterCsvRosteringZip(
  bytes: Uint8Array,
  options: OneRosterCsvPackageOptions & OneRosterCsvReferenceValidationOptions = {},
): Result<OneRosterCsvValidatedRosteringPackage, readonly OneRosterCsvPackageDiagnostic[]> {
  return readValidatedProfile(
    readPackageZip(bytes, options),
    parseOneRosterCsvRosteringPackage,
    (pkg) => validateRostering(pkg, options),
  );
}

/** Validate duplicate sourcedIds and core rostering references in a typed package. */
export function validateOneRosterCsvRosteringPackage(
  packageValue: OneRosterCsvRosteringPackage,
  options: OneRosterCsvReferenceValidationOptions = {},
): Result<OneRosterCsvValidatedRosteringPackage, readonly OneRosterCsvPackageDiagnostic[]> {
  return runSyncResult(validateRostering(packageValue, options));
}

function validateRostering(
  packageValue: OneRosterCsvRosteringPackage,
  options: OneRosterCsvReferenceValidationOptions,
): Effect.Effect<OneRosterCsvValidatedRosteringPackage, readonly OneRosterCsvPackageDiagnostic[]> {
  return Effect.gen(function* () {
    const { indexes, diagnostics } = yield* collectOneRosterCsvRosteringValidation(
      packageValue,
      options,
    );
    if (diagnostics.length > 0) return yield* Effect.fail(diagnostics);
    return { rosteringPackage: packageValue, indexes };
  });
}

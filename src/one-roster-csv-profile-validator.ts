import * as Effect from "effect/Effect";
import { runSyncResult } from "./effect-result.js";
import { readPackageZip, readValidatedProfile } from "./one-roster-csv-read.js";
import type { OneRosterCsvPackage, OneRosterCsvPackageOptions } from "./one-roster-csv-package.js";
import type { OneRosterCsvPackageDiagnostic } from "./one-roster-csv-package-diagnostic.js";
import type {
  OneRosterCsvProfileValidationCollectionOptions,
  OneRosterCsvProfileValidationState,
} from "./one-roster-csv-profile-validation.js";
import type { OneRosterCsvReferenceValidationOptions } from "./one-roster-csv-record-reference-validation.js";
import type {
  OneRosterCsvRosteringValidationState,
  OneRosterCsvValidatedRosteringPackage,
} from "./one-roster-csv-rostering-validation.js";
import type { OneRosterCsvRosteringPackage } from "./one-roster-csv-rostering-types.js";
import type { Result } from "./result.js";

/** Create parse, validate, and collect entry points for a typed profile package. */
export function createProfilePackageValidator<
  TPackage extends { readonly rosteringPackage: OneRosterCsvRosteringPackage },
  TIndexes,
  TValidatedPackage,
>(config: {
  readonly parsePackage: (
    pkg: OneRosterCsvPackage,
  ) => Result<TPackage, readonly OneRosterCsvPackageDiagnostic[]>;
  readonly collectValidation: (
    packageValue: TPackage,
    options?: OneRosterCsvProfileValidationCollectionOptions,
  ) => Effect.Effect<OneRosterCsvProfileValidationState<TIndexes>>;
  readonly toValidatedPackage: (
    packageValue: TPackage,
    validation: OneRosterCsvProfileValidationState<TIndexes>,
  ) => TValidatedPackage;
}): {
  readonly parseAndValidateZip: (
    bytes: Uint8Array,
    options?: OneRosterCsvPackageOptions & OneRosterCsvReferenceValidationOptions,
  ) => Result<TValidatedPackage, readonly OneRosterCsvPackageDiagnostic[]>;
  readonly validatePackage: (
    packageValue: TPackage,
    options?: OneRosterCsvReferenceValidationOptions,
  ) => Result<TValidatedPackage, readonly OneRosterCsvPackageDiagnostic[]>;
} {
  const validate = (
    packageValue: TPackage,
    options: OneRosterCsvReferenceValidationOptions,
  ): Effect.Effect<TValidatedPackage, readonly OneRosterCsvPackageDiagnostic[]> =>
    Effect.gen(function* () {
      const validation = yield* config.collectValidation(packageValue, {
        referenceOptions: options,
      });
      if (validation.diagnostics.length > 0) return yield* Effect.fail(validation.diagnostics);
      return config.toValidatedPackage(packageValue, validation);
    });

  const parseAndValidateZip = (
    bytes: Uint8Array,
    options: OneRosterCsvPackageOptions & OneRosterCsvReferenceValidationOptions = {},
  ): Result<TValidatedPackage, readonly OneRosterCsvPackageDiagnostic[]> => {
    return readValidatedProfile(readPackageZip(bytes, options), config.parsePackage, (pkg) =>
      validate(pkg, options),
    );
  };

  return {
    parseAndValidateZip,
    validatePackage: (pkg, options = {}) => runSyncResult(validate(pkg, options)),
  };
}

/** Build the rostering slice shared by validated profile packages. */
export function validatedRosteringPackage(
  rosteringPackage: OneRosterCsvRosteringPackage,
  validation: OneRosterCsvRosteringValidationState,
): OneRosterCsvValidatedRosteringPackage {
  return {
    rosteringPackage,
    indexes: validation.indexes,
  };
}

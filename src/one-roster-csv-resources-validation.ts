import { parseOneRosterCsvResourcesPackage } from "./one-roster-csv-resources.js";
import type {
  OneRosterCsvResourcesPackage,
  OneRosterCsvResourcesReferenceIndexes,
} from "./one-roster-csv-resources-types.js";
import type { OneRosterCsvPackageOptions } from "./one-roster-csv-package.js";
import type { OneRosterCsvPackageDiagnostic } from "./one-roster-csv-package-diagnostic.js";
import {
  createProfilePackageValidator,
  validatedRosteringPackage,
} from "./one-roster-csv-profile-validator.js";
import type {
  OneRosterCsvRosteringValidationState,
  OneRosterCsvValidatedRosteringPackage,
} from "./one-roster-csv-rostering-validation.js";
import type { Result } from "./result.js";
import { collectOneRosterCsvResourcesValidation } from "./one-roster-csv-resources-references.js";
import type { OneRosterCsvReferenceValidationOptions } from "./one-roster-csv-reference-options.js";

export type { OneRosterCsvResourcesReferenceIndexes } from "./one-roster-csv-resources-types.js";
export type { OneRosterCsvReferenceValidationOptions as OneRosterCsvResourcesValidationOptions } from "./one-roster-csv-reference-options.js";

/** OneRoster CSV resources package that has passed duplicate and reference validation. */
export type OneRosterCsvValidatedResourcesPackage = {
  readonly resourcesPackage: OneRosterCsvResourcesPackage;
  readonly rosteringValidation: OneRosterCsvValidatedRosteringPackage;
  readonly indexes: OneRosterCsvResourcesReferenceIndexes;
};

/** Accumulated resources validation state, including indexes even when diagnostics exist. */
export type OneRosterCsvResourcesValidationState = {
  readonly rosteringValidation: OneRosterCsvRosteringValidationState;
  readonly indexes: OneRosterCsvResourcesReferenceIndexes;
  readonly diagnostics: readonly OneRosterCsvPackageDiagnostic[];
};

const resourcesValidator = createProfilePackageValidator<
  OneRosterCsvResourcesPackage,
  OneRosterCsvResourcesReferenceIndexes,
  OneRosterCsvValidatedResourcesPackage
>({
  parsePackage: parseOneRosterCsvResourcesPackage,
  collectValidation: collectOneRosterCsvResourcesValidation,
  toValidatedPackage: (packageValue, validation) => ({
    resourcesPackage: packageValue,
    rosteringValidation: validatedRosteringPackage(
      packageValue.rosteringPackage,
      validation.rosteringValidation,
    ),
    indexes: validation.indexes,
  }),
});

/** Parse a OneRoster CSV ZIP archive and validate resources plus rostering references. */
export function parseAndValidateOneRosterCsvResourcesZip(
  bytes: Uint8Array,
  options: OneRosterCsvPackageOptions & OneRosterCsvReferenceValidationOptions = {},
): Result<OneRosterCsvValidatedResourcesPackage, readonly OneRosterCsvPackageDiagnostic[]> {
  return resourcesValidator.parseAndValidateZip(bytes, options);
}

/** Validate duplicate sourcedIds and direct references in a typed resources package. */
export function validateOneRosterCsvResourcesPackage(
  packageValue: OneRosterCsvResourcesPackage,
  options: OneRosterCsvReferenceValidationOptions = {},
): Result<OneRosterCsvValidatedResourcesPackage, readonly OneRosterCsvPackageDiagnostic[]> {
  return resourcesValidator.validatePackage(packageValue, options);
}

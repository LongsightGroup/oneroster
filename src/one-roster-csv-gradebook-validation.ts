import { parseOneRosterCsvGradebookPackage } from "./one-roster-csv-gradebook.js";
import type {
  OneRosterCsvGradebookPackage,
  OneRosterCsvGradebookReferenceIndexes,
} from "./one-roster-csv-gradebook-types.js";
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
import { collectOneRosterCsvGradebookValidation } from "./one-roster-csv-gradebook-references.js";
import type { OneRosterCsvReferenceValidationOptions } from "./one-roster-csv-reference-options.js";

export type { OneRosterCsvGradebookReferenceIndexes } from "./one-roster-csv-gradebook-types.js";
export type { OneRosterCsvReferenceValidationOptions as OneRosterCsvGradebookValidationOptions } from "./one-roster-csv-reference-options.js";

/** OneRoster CSV gradebook package that has passed duplicate and reference validation. */
export type OneRosterCsvValidatedGradebookPackage = {
  readonly gradebookPackage: OneRosterCsvGradebookPackage;
  readonly rosteringValidation: OneRosterCsvValidatedRosteringPackage;
  readonly indexes: OneRosterCsvGradebookReferenceIndexes;
};

/** Accumulated gradebook validation state, including indexes even when diagnostics exist. */
export type OneRosterCsvGradebookValidationState = {
  readonly rosteringValidation: OneRosterCsvRosteringValidationState;
  readonly indexes: OneRosterCsvGradebookReferenceIndexes;
  readonly diagnostics: readonly OneRosterCsvPackageDiagnostic[];
};

const gradebookValidator = createProfilePackageValidator<
  OneRosterCsvGradebookPackage,
  OneRosterCsvGradebookReferenceIndexes,
  OneRosterCsvValidatedGradebookPackage
>({
  parsePackage: parseOneRosterCsvGradebookPackage,
  collectValidation: collectOneRosterCsvGradebookValidation,
  toValidatedPackage: (packageValue, validation) => ({
    gradebookPackage: packageValue,
    rosteringValidation: validatedRosteringPackage(
      packageValue.rosteringPackage,
      validation.rosteringValidation,
    ),
    indexes: validation.indexes,
  }),
});

/** Parse a OneRoster CSV ZIP archive and validate gradebook plus rostering references. */
export function parseAndValidateOneRosterCsvGradebookZip(
  bytes: Uint8Array,
  options: OneRosterCsvPackageOptions & OneRosterCsvReferenceValidationOptions = {},
): Result<OneRosterCsvValidatedGradebookPackage, readonly OneRosterCsvPackageDiagnostic[]> {
  return gradebookValidator.parseAndValidateZip(bytes, options);
}

/** Validate duplicate sourcedIds and direct references in a typed gradebook package. */
export function validateOneRosterCsvGradebookPackage(
  packageValue: OneRosterCsvGradebookPackage,
  options: OneRosterCsvReferenceValidationOptions = {},
): Result<OneRosterCsvValidatedGradebookPackage, readonly OneRosterCsvPackageDiagnostic[]> {
  return gradebookValidator.validatePackage(packageValue, options);
}

import type { ZipSource } from "./zip-stream.js";
import { collectValidatedZip, zipDiagnostics } from "./one-roster-csv-validation-stream.js";
import { collectOneRosterCsvResourcesValidation } from "./one-roster-csv-resources-references.js";
import { collectOneRosterCsvGradebookValidation } from "./one-roster-csv-gradebook-references.js";
import { collectOneRosterCsvRosteringValidation } from "./one-roster-csv-rostering-references.js";
import * as Effect from "effect/Effect";
import { runPromiseResult, runSyncResult } from "./effect-result.js";
import { readPackageEntries, readPackageZip, readProfile } from "./one-roster-csv-read.js";
import {
  type OneRosterCsvGradebookValidationState,
  type OneRosterCsvValidatedGradebookPackage,
} from "./one-roster-csv-gradebook-validation.js";
import {
  buildEnrollmentRelationshipIndexes,
  type OneRosterEnrollmentRelationshipIndexes,
} from "./one-roster-csv-enrollment-indexes.js";
import {
  buildOneRosterCsvFullResolvedIndexes,
  type OneRosterCsvResolvedFullPackage,
} from "./one-roster-csv-full-resolved.js";
import {
  parseOneRosterCsvFullPackage,
  type OneRosterCsvFullPackage,
} from "./one-roster-csv-full.js";
import { validateOneRosterCsvFullSemanticRules } from "./one-roster-csv-full-semantics.js";
import {
  oneRosterCsvFilesToZipEntries,
  type OneRosterCsvPackageEntriesOptions,
  type OneRosterCsvPackageOptions,
} from "./one-roster-csv-package.js";
import type { OneRosterCsvPackageDiagnostic } from "./one-roster-csv-package-diagnostic.js";
import { validatedRosteringPackage } from "./one-roster-csv-profile-validator.js";
import type { OneRosterCsvReferenceValidationOptions } from "./one-roster-csv-reference-options.js";
import {
  type OneRosterCsvResourcesValidationState,
  type OneRosterCsvValidatedResourcesPackage,
} from "./one-roster-csv-resources-validation.js";
import {
  type OneRosterCsvRosteringValidationState,
  type OneRosterCsvValidatedRosteringPackage,
} from "./one-roster-csv-rostering-validation.js";
import type { Result } from "./result.js";
import type { ZipEntry } from "./zip.js";

export type { OneRosterCsvReferenceValidationOptions as OneRosterCsvFullValidationOptions } from "./one-roster-csv-reference-options.js";

/** Options for parsing and validating full OneRoster CSV ZIP packages. */
export type OneRosterCsvFullZipValidationOptions = OneRosterCsvPackageOptions &
  OneRosterCsvReferenceValidationOptions;

/** Backward-compatible alias for full ZIP package validation options. */
export type OneRosterCsvFullPackageValidationOptions = OneRosterCsvFullZipValidationOptions;

/** Options for validating already-extracted full OneRoster CSV package entries. */
export type OneRosterCsvFullEntriesValidationOptions = OneRosterCsvPackageEntriesOptions &
  OneRosterCsvReferenceValidationOptions;

/** OneRoster CSV full package that has passed duplicate, reference and semantic validation. */
export type OneRosterCsvValidatedFullPackage = OneRosterCsvResolvedFullPackage & {
  readonly rosteringValidation: OneRosterCsvValidatedRosteringPackage;
  readonly gradebookValidation: OneRosterCsvValidatedGradebookPackage;
  readonly resourcesValidation: OneRosterCsvValidatedResourcesPackage;
};

/** Parse a streamed OneRoster CSV ZIP archive and validate all supported CSV record layers. */
export function parseAndValidateOneRosterCsvFullZipStream(
  source: ZipSource,
  options: OneRosterCsvFullZipValidationOptions = {},
): Promise<Result<OneRosterCsvValidatedFullPackage, readonly OneRosterCsvPackageDiagnostic[]>> {
  return runPromiseResult(
    Effect.map(collectValidatedZip(source, options), ({ packageValue, validation }) =>
      buildValidatedPackage(packageValue, validation),
    ),
  );
}

/** Yield diagnostics in arrival order. Consume through EOF to include final archive and package checks. */
export function streamOneRosterCsvFullZipDiagnostics(
  source: ZipSource,
  options: OneRosterCsvFullZipValidationOptions = {},
): AsyncIterable<OneRosterCsvPackageDiagnostic> {
  return zipDiagnostics(source, options);
}

/** Parse a OneRoster CSV ZIP archive and validate all supported CSV record layers. */
export function parseAndValidateOneRosterCsvFullZip(
  bytes: Uint8Array,
  options: OneRosterCsvFullZipValidationOptions = {},
): Result<OneRosterCsvValidatedFullPackage, readonly OneRosterCsvPackageDiagnostic[]> {
  return runSyncResult(
    Effect.flatMap(
      readProfile(readPackageZip(bytes, options), parseOneRosterCsvFullPackage),
      (pkg) => validateFullPackageEffect(pkg, options),
    ),
  );
}

/**
 * Parse in-memory root-level OneRoster CSV files and validate all supported CSV record layers.
 * String values are encoded as UTF-8 and byte values are parsed unchanged.
 */
export function parseAndValidateOneRosterCsvFullFiles(
  files: Readonly<Record<string, string | Uint8Array>>,
  options: OneRosterCsvFullEntriesValidationOptions = {},
): Result<OneRosterCsvValidatedFullPackage, readonly OneRosterCsvPackageDiagnostic[]> {
  return parseAndValidateOneRosterCsvFullEntries(oneRosterCsvFilesToZipEntries(files), options);
}

/** Parse already-extracted CSV package entries and validate all supported CSV record layers. */
export function parseAndValidateOneRosterCsvFullEntries(
  entries: readonly ZipEntry[],
  options: OneRosterCsvFullEntriesValidationOptions = {},
): Result<OneRosterCsvValidatedFullPackage, readonly OneRosterCsvPackageDiagnostic[]> {
  return runSyncResult(
    Effect.flatMap(
      readProfile(readPackageEntries(entries, options), parseOneRosterCsvFullPackage),
      (pkg) => validateFullPackageEffect(pkg, options),
    ),
  );
}

/** Validate duplicate sourcedIds, direct references and semantic rules in all supported CSV record layers. */
export function validateOneRosterCsvFullPackage(
  packageValue: OneRosterCsvFullPackage,
  options: OneRosterCsvReferenceValidationOptions = {},
): Result<OneRosterCsvValidatedFullPackage, readonly OneRosterCsvPackageDiagnostic[]> {
  return runSyncResult(validateFullPackageEffect(packageValue, options));
}

function validateFullPackageEffect(
  packageValue: OneRosterCsvFullPackage,
  options: OneRosterCsvReferenceValidationOptions,
): Effect.Effect<OneRosterCsvValidatedFullPackage, readonly OneRosterCsvPackageDiagnostic[]> {
  return Effect.gen(function* () {
    const validation = yield* collectOneRosterCsvFullReferences(packageValue, options);
    const references = validation.diagnostics;
    yield* validateOneRosterCsvFullSemanticRules({
      packageValue,
      rosteringIndexes: validation.rosteringValidation.indexes,
      gradebookIndexes: validation.gradebookValidation.indexes,
      resourcesIndexes: validation.resourcesValidation.indexes,
      enrollmentIndexes: validation.enrollmentIndexes,
      referenceMode: options.referenceMode ?? "bulkOnly",
    }).pipe(Effect.mapError((errors) => [...references, ...errors]));
    if (references.length > 0) return yield* Effect.fail(references);
    return buildValidatedPackage(packageValue, validation);
  });
}

function buildValidatedPackage(
  packageValue: OneRosterCsvFullPackage,
  validation: OneRosterCsvFullValidationState,
): OneRosterCsvValidatedFullPackage {
  const rosteringValidation = validatedRosteringPackage(
    packageValue.rosteringPackage,
    validation.rosteringValidation,
  );
  const gradebookValidation = {
    gradebookPackage: packageValue.gradebookPackage,
    rosteringValidation,
    indexes: validation.gradebookValidation.indexes,
  };
  const resourcesValidation = {
    resourcesPackage: packageValue.resourcesPackage,
    rosteringValidation,
    indexes: validation.resourcesValidation.indexes,
  };

  return {
    fullPackage: packageValue,
    rosteringValidation,
    gradebookValidation,
    resourcesValidation,
    resolvedIndexes: buildOneRosterCsvFullResolvedIndexes({
      fullPackage: packageValue,
      rosteringIndexes: rosteringValidation.indexes,
      gradebookIndexes: gradebookValidation.indexes,
      resourcesIndexes: resourcesValidation.indexes,
      enrollmentIndexes: validation.enrollmentIndexes,
    }),
  };
}

/** Full-package indexes and reference diagnostics. */
export type OneRosterCsvFullValidationState = {
  readonly rosteringValidation: OneRosterCsvRosteringValidationState;
  readonly gradebookValidation: OneRosterCsvGradebookValidationState;
  readonly resourcesValidation: OneRosterCsvResourcesValidationState;
  readonly enrollmentIndexes: OneRosterEnrollmentRelationshipIndexes;
  readonly diagnostics: readonly OneRosterCsvPackageDiagnostic[];
};

function collectOneRosterCsvFullReferences(
  packageValue: OneRosterCsvFullPackage,
  options: OneRosterCsvReferenceValidationOptions,
): Effect.Effect<OneRosterCsvFullValidationState> {
  return Effect.gen(function* () {
    const rosteringValidation = yield* collectOneRosterCsvRosteringValidation(
      packageValue.rosteringPackage,
      options,
    );
    const shared = { referenceOptions: options, rosteringValidation };
    const { enrollmentIndexes, gradebookValidation, resourcesValidation } = yield* Effect.all({
      enrollmentIndexes: Effect.sync(() =>
        buildEnrollmentRelationshipIndexes(packageValue.rosteringPackage.enrollments),
      ),
      gradebookValidation: collectOneRosterCsvGradebookValidation(
        packageValue.gradebookPackage,
        shared,
      ),
      resourcesValidation: collectOneRosterCsvResourcesValidation(
        packageValue.resourcesPackage,
        shared,
      ),
    });
    return {
      rosteringValidation,
      gradebookValidation,
      resourcesValidation,
      enrollmentIndexes,
      diagnostics: [
        ...rosteringValidation.diagnostics,
        ...gradebookValidation.diagnostics,
        ...resourcesValidation.diagnostics,
      ],
    };
  });
}

import { collectOneRosterCsvRosteringValidation } from "./one-roster-csv-rostering-references.js";
import * as Effect from "effect/Effect";
import type { ReferenceIndexBuild } from "./one-roster-csv-record-tables.js";
import {
  buildProfileReferenceValidationContextBase,
  type OneRosterCsvProfileReferenceValidationContextBase,
} from "./one-roster-csv-profile-reference-context.js";
import type { OneRosterCsvPackageDiagnostic } from "./one-roster-csv-package-diagnostic.js";
import type {
  OneRosterCsvReferenceRule,
  OneRosterCsvReferenceValidationOptions,
} from "./one-roster-csv-record-reference-validation.js";
import { validateOneRosterCsvReferences } from "./one-roster-csv-record-reference-validation.js";
import { type OneRosterCsvRosteringValidationState } from "./one-roster-csv-rostering-validation.js";
import type { OneRosterCsvRosteringPackage } from "./one-roster-csv-rostering-types.js";

export type { OneRosterCsvReferenceValidationOptions } from "./one-roster-csv-record-reference-validation.js";

/** Optional shared rostering validation state for composed profile validators. */
export type OneRosterCsvProfileValidationCollectionOptions = {
  readonly referenceOptions?: OneRosterCsvReferenceValidationOptions;
  readonly rosteringValidation?: OneRosterCsvRosteringValidationState | undefined;
};

/** Accumulated profile validation state, including rostering and profile indexes. */
export type OneRosterCsvProfileValidationState<TIndexes> = {
  readonly rosteringValidation: OneRosterCsvRosteringValidationState;
  readonly indexes: TIndexes;
  readonly diagnostics: readonly OneRosterCsvPackageDiagnostic[];
};

/** Reuse the full package's rostering indexes or validate rostering for a standalone profile. */
export function createProfileReferenceValidator<
  TPackage extends { readonly rosteringPackage: OneRosterCsvRosteringPackage },
  TIndexes,
>(config: {
  readonly buildIndexes: (packageValue: TPackage) => ReferenceIndexBuild<TIndexes>;
  readonly rules: readonly OneRosterCsvReferenceRule<
    OneRosterCsvProfileReferenceValidationContextBase<TPackage, TIndexes>
  >[];
}) {
  return (
    packageValue: TPackage,
    options: OneRosterCsvProfileValidationCollectionOptions = {},
  ): Effect.Effect<OneRosterCsvProfileValidationState<TIndexes>> =>
    Effect.gen(function* () {
      const { rosteringPackage } = packageValue;
      const rosteringValidation =
        options.rosteringValidation ??
        (yield* collectOneRosterCsvRosteringValidation(rosteringPackage, options.referenceOptions));
      const { indexes, diagnostics } = yield* config.buildIndexes(packageValue);
      const context = buildProfileReferenceValidationContextBase(
        packageValue,
        rosteringPackage,
        rosteringValidation.indexes,
        indexes,
        options.referenceOptions?.referenceMode ?? "bulkOnly",
      );
      const references = yield* validateOneRosterCsvReferences(config.rules, context);
      return {
        rosteringValidation,
        indexes,
        diagnostics: [
          ...(options.rosteringValidation === undefined ? rosteringValidation.diagnostics : []),
          ...diagnostics,
          ...references,
        ],
      };
    });
}

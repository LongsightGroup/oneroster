import * as Effect from "effect/Effect";
import {
  packageDiagnostic,
  type OneRosterCsvPackageDiagnostic,
} from "./one-roster-csv-package-diagnostic.js";
import type { OneRosterCsvDataFileName } from "./one-roster-csv-file.js";
import type { OneRosterGuid } from "./one-roster-csv-primitive.js";
import type { OneRosterCsvRecordSet } from "./one-roster-csv-record-tables.js";
import type { OneRosterCsvRecordBase } from "./one-roster-csv-record-types.js";

import type { OneRosterCsvReferenceValidationMode } from "./one-roster-csv-reference-options.js";
export type {
  OneRosterCsvReferenceValidationMode,
  OneRosterCsvReferenceValidationOptions,
} from "./one-roster-csv-reference-options.js";

/** Base context required by the generic OneRoster CSV reference validator. */
export type OneRosterCsvReferenceValidationContext<TPackage> = {
  readonly packageValue: TPackage;
  readonly referenceMode: OneRosterCsvReferenceValidationMode;
  readonly isTargetFilePresent: (targetFileName: OneRosterCsvDataFileName) => boolean;
};

/** Target record index descriptor for a OneRoster CSV reference rule. */
export type OneRosterCsvReferenceTarget<TContext> = {
  readonly fileName: OneRosterCsvDataFileName;
  readonly getIndex: (context: TContext) => ReadonlyMap<OneRosterGuid, OneRosterCsvRecordBase>;
};

type TargetIds = Pick<ReadonlySet<OneRosterGuid>, "has">;

/** Only the target value and source location are needed for a forward lookup. */
export type PendingReference = { readonly value: OneRosterGuid; readonly rowNumber: number };

/** Executable OneRoster CSV reference validation rule. */
export type OneRosterCsvReferenceRule<TContext> = {
  /** Source table followed by every lookup table this rule reads. */
  readonly files: readonly [OneRosterCsvDataFileName, OneRosterCsvDataFileName];
  /** Bind one table's record view, target lookup and output buffers once. */
  readonly prepare: (
    context: TContext,
    diagnostics: OneRosterCsvPackageDiagnostic[],
    ids?: TargetIds,
    pending?: PendingReference[],
  ) => () => void;
  readonly resolve: (
    context: TContext,
    pending: readonly PendingReference[],
    ids?: TargetIds,
  ) => Iterable<OneRosterCsvPackageDiagnostic>;
};

/** Declarative input for one OneRoster CSV reference validation rule. */
export type OneRosterCsvReferenceRuleInput<
  TContext extends OneRosterCsvReferenceValidationContext<TPackage>,
  TPackage,
  TIndexes,
  TRecord extends OneRosterCsvRecordBase,
> = {
  readonly source: OneRosterCsvRecordSet<TPackage, TIndexes, TRecord>;
  readonly field: string;
  readonly target: OneRosterCsvReferenceTarget<TContext>;
  readonly getReferenceValues: (record: TRecord) => ReadonlyArray<OneRosterGuid>;
};

/** Build a reference target backed by one typed record-set index. */
export function oneRosterCsvRecordSetTarget<
  TContext,
  TPackage,
  TIndexes,
  TRecord extends OneRosterCsvRecordBase,
>(
  recordSet: OneRosterCsvRecordSet<TPackage, TIndexes, TRecord>,
  getIndexes: (context: TContext) => TIndexes,
): OneRosterCsvReferenceTarget<TContext> {
  return {
    fileName: recordSet.fileName,
    getIndex: (context) => recordSet.getIndex(getIndexes(context)),
  };
}

/** Build an executable reference rule from declarative source, target, and field descriptors. */
export function defineOneRosterCsvReferenceRule<
  TContext extends OneRosterCsvReferenceValidationContext<TPackage>,
  TPackage,
  TIndexes,
  TRecord extends OneRosterCsvRecordBase,
>(
  rule: OneRosterCsvReferenceRuleInput<TContext, TPackage, TIndexes, TRecord>,
): OneRosterCsvReferenceRule<TContext> {
  function missing(rowNumber: number) {
    return missingTargetRecordDiagnostic(
      rowNumber,
      rule.source.fileName,
      rule.field,
      rule.target.fileName,
    );
  }
  return {
    files: [rule.source.fileName, rule.target.fileName],
    prepare(context, diagnostics, ids, pending) {
      const present = context.isTargetFilePresent(rule.target.fileName);
      const targetIndex = ids ?? rule.target.getIndex(context);
      // Streaming decoders update this single-row view in place. Batch callers pass all rows.
      const records = rule.source.getRecords(context.packageValue);
      return () => {
        for (const record of records) {
          if (!shouldValidateReferences(context, record)) continue;
          const values = rule.getReferenceValues(record);
          if (!values.length) continue;
          if (!present) {
            diagnostics.push(
              missingTargetFileDiagnostic(
                record,
                rule.source.fileName,
                rule.field,
                rule.target.fileName,
              ),
            );
            continue;
          }
          for (const value of values) {
            if (targetIndex.has(value)) continue;
            if (pending) pending.push({ value, rowNumber: record.rowNumber });
            else diagnostics.push(missing(record.rowNumber));
          }
        }
      };
    },
    *resolve(context, pending, ids) {
      const targetIndex = ids ?? rule.target.getIndex(context);
      for (const ref of pending) if (!targetIndex.has(ref.value)) yield missing(ref.rowNumber);
    },
  };
}

/** Validate all supplied OneRoster CSV reference rules against a package context. */
export function validateOneRosterCsvReferences<TContext>(
  rules: readonly OneRosterCsvReferenceRule<TContext>[],
  context: TContext,
): Effect.Effect<readonly OneRosterCsvPackageDiagnostic[]> {
  return Effect.gen(function* () {
    const [, failures] = yield* Effect.partition(rules, (rule) => {
      const diagnostics: OneRosterCsvPackageDiagnostic[] = [];
      const validate = rule.prepare(context, diagnostics);
      validate();
      return diagnostics.length === 0 ? Effect.void : Effect.fail(diagnostics);
    });
    return failures.flat();
  });
}

/** Return a singleton reference list for a present optional reference. */
export function optionalOneRosterCsvReference(
  value: OneRosterGuid | undefined,
): ReadonlyArray<OneRosterGuid> {
  if (value === undefined) {
    return [];
  }

  return [value];
}

function shouldValidateReferences<TPackage>(
  context: OneRosterCsvReferenceValidationContext<TPackage>,
  sourceRecord: OneRosterCsvRecordBase,
): boolean {
  return context.referenceMode === "allRows" || sourceRecord.lifecycle.mode === "bulk";
}

function missingTargetFileDiagnostic(
  sourceRecord: OneRosterCsvRecordBase,
  sourceFileName: OneRosterCsvDataFileName,
  field: string,
  targetFileName: OneRosterCsvDataFileName,
): OneRosterCsvPackageDiagnostic {
  return packageDiagnostic({
    code: "reference.missing_target_file",
    message: "OneRoster reference target file is not supplied by the package.",
    fileName: sourceFileName,
    rowNumber: sourceRecord.rowNumber,
    field,
    expected: targetFileName,
    actual: "absent",
  });
}

function missingTargetRecordDiagnostic(
  rowNumber: number,
  sourceFileName: OneRosterCsvDataFileName,
  field: string,
  targetFileName: OneRosterCsvDataFileName,
): OneRosterCsvPackageDiagnostic {
  return packageDiagnostic({
    code: "reference.missing_target_record",
    message: "OneRoster reference target record is missing from the supplied target file.",
    fileName: sourceFileName,
    rowNumber,
    field,
    expected: targetFileName,
    actual: "missing",
  });
}

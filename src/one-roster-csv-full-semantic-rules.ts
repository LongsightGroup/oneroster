import type { OneRosterCsvDataFileName } from "./one-roster-csv-file.js";
import type { OneRosterCsvRecordBase } from "./one-roster-csv-record-types.js";
import type { OneRosterCsvFullSemanticContext } from "./one-roster-csv-full-semantic-context.js";
import {
  shouldValidateSemanticRecord,
  type SemanticDiagnosticInput,
} from "./one-roster-csv-full-semantic-diagnostic.js";

/** Each check yields only the diagnostics for records that failed its policy. */
export type SemanticRule = {
  /** Source table followed by every lookup table this rule reads. */
  readonly files: readonly [OneRosterCsvDataFileName, ...OneRosterCsvDataFileName[]];
  readonly wholeTable?: boolean;
  readonly validate: (
    context: OneRosterCsvFullSemanticContext,
  ) => Iterable<SemanticDiagnosticInput>;
};

/** Declarative semantic validation rule for a typed record collection. */
export type SemanticRowRule<TRecord extends OneRosterCsvRecordBase> = {
  readonly records: ReadonlyArray<TRecord>;
  readonly when?: (record: TRecord, context: OneRosterCsvFullSemanticContext) => boolean;
  readonly satisfies: (record: TRecord, context: OneRosterCsvFullSemanticContext) => boolean;
  readonly diagnostic: (record: TRecord) => SemanticDiagnosticInput;
};

/** Check a column in row order, skipping out-of-scope delta records. */
export function* checkSemanticRows<TRecord extends OneRosterCsvRecordBase>(
  context: OneRosterCsvFullSemanticContext,
  rule: SemanticRowRule<TRecord>,
): Iterable<SemanticDiagnosticInput> {
  for (const record of rule.records) {
    if (!shouldValidateSemanticRecord(context, record)) continue;
    if (rule.when !== undefined && !rule.when(record, context)) continue;
    if (!rule.satisfies(record, context)) yield rule.diagnostic(record);
  }
}

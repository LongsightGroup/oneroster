import * as Schema from "effect/Schema";
import type { OneRosterExtensionVocabularyToken } from "./one-roster-csv-record-types.js";

/** A compiled vocabulary retains the normative order for expected-value diagnostics. */
export interface CsvVocabulary<T extends string> {
  readonly values: readonly T[];
  readonly is: (value: string) => value is T;
}

/** Compile once for an entire column, including list-valued cells. */
export function csvVocabulary<T extends string>(values: readonly T[]): CsvVocabulary<T> {
  return { values, is: Schema.is(Schema.Literals(values)) };
}

/** Accept non-empty extension tokens only on fields that opt into extensions. */
export const isExtensionVocabularyToken: (
  input: string,
) => input is OneRosterExtensionVocabularyToken = Schema.is(
  Schema.String.pipe(
    Schema.refine(
      (value): value is OneRosterExtensionVocabularyToken =>
        value.startsWith("ext:") && value.length > 4,
    ),
  ),
);

/** Typed user identifiers and score scale mappings both require {lhs:rhs}. */
export const isBracedPair: (value: string) => boolean = Schema.is(
  Schema.String.check(Schema.isPattern(/^\{[^:]+:[^:]+\}$/u)),
);

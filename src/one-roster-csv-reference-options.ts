/** Controls which row lifecycles participate in reference validation. */
export type OneRosterCsvReferenceValidationMode = "bulkOnly" | "allRows";

/** Options for semantic OneRoster CSV reference validation. */
export type OneRosterCsvReferenceValidationOptions = {
  readonly referenceMode?: OneRosterCsvReferenceValidationMode;
};

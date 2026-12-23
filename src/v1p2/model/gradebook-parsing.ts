/** An aligned learning-objective identifier set. */
export interface OneRosterV1p2LearningObjectiveSet {
  readonly source: OneRosterV1p2LearningObjectiveSource;
  readonly learningObjectiveIds: ReadonlyArray<string>;
}

/** An aligned learning-objective result set. */
export interface OneRosterV1p2LearningObjectiveScoreSet {
  readonly source: OneRosterV1p2LearningObjectiveSource;
  readonly learningObjectiveResults: ReadonlyArray<OneRosterV1p2LearningObjectiveResult>;
}

/** A learning-objective source token. */
export type OneRosterV1p2LearningObjectiveSource =
  | "case"
  | "unknown"
  | (string & {
      readonly __oneRosterV1p2LearningObjectiveSource: unique symbol;
    });

/** A score associated with one learning objective. */
export interface OneRosterV1p2LearningObjectiveResult {
  readonly learningObjectiveId: string;
  readonly score?: number;
  readonly textScore?: string;
}

/** Profile source vocabulary shared by the gradebook and assessment bindings. */
export function isLearningObjectiveSource(value: string): boolean {
  return (
    value === "case" || value === "unknown" || /^\/(?!case$)(?!unknown$)[a-z0-9]+$/.test(value)
  );
}

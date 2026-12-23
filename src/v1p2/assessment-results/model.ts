import * as Schema from "effect/Schema";
import type { OneRosterV1p2EntityBase, RootParser } from "../model/entity.js";
import {
  entityFields,
  entityParser,
  reference,
  finiteNumber,
  calendarDate,
} from "../model/entity-schema.js";
import { objectiveSchemas, scoreStatus, resultFlags } from "../model/gradebook-schema.js";
import { isLearningObjectiveSource } from "../model/gradebook-parsing.js";
import type { OneRosterV1p2Date, OneRosterV1p2ExtensionToken } from "../model/primitive.js";
import type { OneRosterV1p2Reference } from "../model/reference.js";

/** Assessment Results Profile v1.0 learning-objective source vocabulary for OneRoster 1.2. */
export type OneRosterV1p2AssessmentLearningObjectiveSource =
  | "case"
  | "unknown"
  | (string & { readonly __oneRosterV1p2AssessmentLearningObjectiveSource: unique symbol });

/** An assessment line item learning-objective identifier set. */
export interface OneRosterV1p2AssessmentLearningObjectiveSet {
  readonly source: OneRosterV1p2AssessmentLearningObjectiveSource;
  readonly learningObjectiveIds: ReadonlyArray<string>;
}

/** A learning-objective score associated with an assessment result. */
export interface OneRosterV1p2AssessmentLearningObjectiveResult {
  readonly learningObjectiveId: string;
  readonly score?: number;
  readonly textScore?: string;
}

/** An assessment result learning-objective score set. */
export interface OneRosterV1p2AssessmentLearningObjectiveScoreSet {
  readonly source: OneRosterV1p2AssessmentLearningObjectiveSource;
  readonly learningObjectiveResults: ReadonlyArray<OneRosterV1p2AssessmentLearningObjectiveResult>;
}

/** A score-status token from the Assessment Results Profile v1.0 vocabulary. */
export type OneRosterV1p2AssessmentScoreStatus =
  | "exempt"
  | "fully graded"
  | "not submitted"
  | "partially graded"
  | "submitted"
  | OneRosterV1p2ExtensionToken;

/** An assessment line item from the Assessment Results Profile v1.0 for OneRoster 1.2. */
export interface OneRosterV1p2AssessmentLineItem extends OneRosterV1p2EntityBase {
  readonly title: string;
  readonly description?: string;
  readonly class?: OneRosterV1p2Reference<"class">;
  readonly parentAssessmentLineItem?: OneRosterV1p2Reference<"assessmentLineItem">;
  readonly scoreScale?: OneRosterV1p2Reference<"scoreScale">;
  readonly resultValueMin?: number;
  readonly resultValueMax?: number;
  readonly learningObjectiveSet?: ReadonlyArray<OneRosterV1p2AssessmentLearningObjectiveSet>;
}

/** An assessment result from the Assessment Results Profile v1.0 for OneRoster 1.2. */
export interface OneRosterV1p2AssessmentResult extends OneRosterV1p2EntityBase {
  readonly assessmentLineItem: OneRosterV1p2Reference<"assessmentLineItem">;
  readonly student: OneRosterV1p2Reference<"user">;
  readonly score?: number;
  readonly textScore?: string;
  readonly scoreDate: OneRosterV1p2Date;
  readonly scoreScale?: OneRosterV1p2Reference<"scoreScale">;
  readonly scorePercentile?: number;
  readonly scoreStatus: OneRosterV1p2AssessmentScoreStatus;
  readonly comment?: string;
  readonly learningObjectiveSet?: ReadonlyArray<OneRosterV1p2AssessmentLearningObjectiveScoreSet>;
  readonly inProgress?: "true" | "false";
  readonly incomplete?: "true" | "false";
  readonly late?: "true" | "false";
  readonly missing?: "true" | "false";
}

const assessmentObjectives = objectiveSchemas(
  (value): value is OneRosterV1p2AssessmentLearningObjectiveSource =>
    isLearningObjectiveSource(value),
  "The assessment learning-objective source is not valid.",
);

/** Parse an Assessment Results Profile v1.0 assessment line item. */
export const parseOneRosterV1p2AssessmentLineItem: RootParser<OneRosterV1p2AssessmentLineItem> =
  entityParser(
    Schema.Struct({
      ...entityFields,
      title: Schema.NonEmptyString,
      description: Schema.optionalKey(Schema.NonEmptyString),
      class: Schema.optionalKey(reference("class")),
      parentAssessmentLineItem: Schema.optionalKey(reference("assessmentLineItem")),
      scoreScale: Schema.optionalKey(reference("scoreScale")),
      resultValueMin: Schema.optionalKey(finiteNumber),
      resultValueMax: Schema.optionalKey(finiteNumber),
      learningObjectiveSet: Schema.optionalKey(Schema.Array(assessmentObjectives.identifiers)),
    }),
  );

/** Parse an Assessment Results Profile v1.0 assessment result. */
export const parseOneRosterV1p2AssessmentResult: RootParser<OneRosterV1p2AssessmentResult> =
  entityParser(
    Schema.Struct({
      ...entityFields,
      assessmentLineItem: reference("assessmentLineItem"),
      student: reference("user"),
      score: Schema.optionalKey(finiteNumber),
      textScore: Schema.optionalKey(Schema.NonEmptyString),
      scoreDate: calendarDate,
      scoreScale: Schema.optionalKey(reference("scoreScale")),
      scorePercentile: Schema.optionalKey(finiteNumber),
      scoreStatus,
      comment: Schema.optionalKey(Schema.NonEmptyString),
      learningObjectiveSet: Schema.optionalKey(Schema.Array(assessmentObjectives.scores)),
      ...resultFlags,
    }),
  );

import * as Schema from "effect/Schema";
import type { OneRosterV1p2EntityBase, RootParser } from "./entity.js";
import {
  entityFields,
  entityParser,
  reference,
  finiteNumber,
  calendarDate,
} from "./entity-schema.js";
import type { OneRosterV1p2Date, OneRosterV1p2ExtensionToken } from "./primitive.js";
import { gradebookObjectives, scoreStatus, resultFlags } from "./gradebook-schema.js";
import type { OneRosterV1p2LearningObjectiveScoreSet } from "./gradebook-parsing.js";
import type { OneRosterV1p2Reference } from "./reference.js";

/** A result score-status vocabulary token. */
export type OneRosterV1p2ScoreStatus =
  | "exempt"
  | "fully graded"
  | "not submitted"
  | "partially graded"
  | "submitted"
  | OneRosterV1p2ExtensionToken;

/** A Gradebook result entity. */
export interface OneRosterV1p2Result extends OneRosterV1p2EntityBase {
  readonly lineItem: OneRosterV1p2Reference<"lineItem">;
  readonly student: OneRosterV1p2Reference<"user">;
  readonly scoreStatus: OneRosterV1p2ScoreStatus;
  readonly scoreDate: OneRosterV1p2Date;
  readonly class?: OneRosterV1p2Reference<"class">;
  readonly scoreScale?: OneRosterV1p2Reference<"scoreScale">;
  readonly score?: number;
  readonly textScore?: string;
  readonly comment?: string;
  readonly learningObjectiveSet?: ReadonlyArray<OneRosterV1p2LearningObjectiveScoreSet>;
  readonly inProgress?: "true" | "false";
  readonly incomplete?: "true" | "false";
  readonly late?: "true" | "false";
  readonly missing?: "true" | "false";
}

/** Parse a Gradebook result entity. */
export const parseOneRosterV1p2Result: RootParser<OneRosterV1p2Result> = entityParser(
  Schema.Struct({
    ...entityFields,
    lineItem: reference("lineItem"),
    student: reference("user"),
    scoreStatus,
    scoreDate: calendarDate,
    class: Schema.optionalKey(reference("class")),
    scoreScale: Schema.optionalKey(reference("scoreScale")),
    score: Schema.optionalKey(finiteNumber),
    textScore: Schema.optionalKey(Schema.NonEmptyString),
    comment: Schema.optionalKey(Schema.NonEmptyString),
    learningObjectiveSet: Schema.optionalKey(Schema.Array(gradebookObjectives.scores)),
    ...resultFlags,
  }),
);

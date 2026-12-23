import * as Schema from "effect/Schema";
import type { OneRosterV1p2EntityBase, RootParser } from "./entity.js";
import {
  entityFields,
  entityParser,
  utcInstant,
  reference,
  finiteNumber,
} from "./entity-schema.js";
import type { OneRosterV1p2DateTime } from "./primitive.js";
import { gradebookObjectives } from "./gradebook-schema.js";
import type { OneRosterV1p2LearningObjectiveSet } from "./gradebook-parsing.js";
import type { OneRosterV1p2Reference } from "./reference.js";

/** A Gradebook line-item entity. */
export interface OneRosterV1p2LineItem extends OneRosterV1p2EntityBase {
  readonly title: string;
  readonly assignDate: OneRosterV1p2DateTime;
  readonly dueDate: OneRosterV1p2DateTime;
  readonly class: OneRosterV1p2Reference<"class">;
  readonly school: OneRosterV1p2Reference<"org">;
  readonly category: OneRosterV1p2Reference<"category">;
  readonly description?: string;
  readonly gradingPeriod?: OneRosterV1p2Reference<"academicSession">;
  readonly academicSession?: OneRosterV1p2Reference<"academicSession">;
  readonly scoreScale?: OneRosterV1p2Reference<"scoreScale">;
  readonly resultValueMin?: number;
  readonly resultValueMax?: number;
  readonly learningObjectiveSet?: ReadonlyArray<OneRosterV1p2LearningObjectiveSet>;
}

/** Parse a Gradebook line-item entity. */
export const parseOneRosterV1p2LineItem: RootParser<OneRosterV1p2LineItem> = entityParser(
  Schema.Struct({
    ...entityFields,
    title: Schema.NonEmptyString,
    assignDate: utcInstant,
    dueDate: utcInstant,
    class: reference("class"),
    school: reference("org"),
    category: reference("category"),
    description: Schema.optionalKey(Schema.NonEmptyString),
    gradingPeriod: Schema.optionalKey(reference("academicSession")),
    academicSession: Schema.optionalKey(reference("academicSession")),
    scoreScale: Schema.optionalKey(reference("scoreScale")),
    resultValueMin: Schema.optionalKey(finiteNumber),
    resultValueMax: Schema.optionalKey(finiteNumber),
    learningObjectiveSet: Schema.optionalKey(Schema.Array(gradebookObjectives.identifiers)),
  }),
);

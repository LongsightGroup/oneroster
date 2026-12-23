import * as Schema from "effect/Schema";
import type { OneRosterV1p2EntityBase, RootParser } from "./entity.js";
import { entityFields, entityParser, reference } from "./entity-schema.js";
import type { OneRosterV1p2Reference } from "./reference.js";

/** A score-scale value mapping. */
export interface OneRosterV1p2ScoreScaleValue {
  readonly itemValueLHS: string;
  readonly itemValueRHS: string;
}

/** A Gradebook score-scale entity. */
export interface OneRosterV1p2ScoreScale extends OneRosterV1p2EntityBase {
  readonly title: string;
  readonly type: string;
  readonly class: OneRosterV1p2Reference<"class">;
  readonly scoreScaleValue: ReadonlyArray<OneRosterV1p2ScoreScaleValue>;
  readonly course?: OneRosterV1p2Reference<"course">;
}

const scaleValue = Schema.Struct({
  itemValueLHS: Schema.NonEmptyString,
  itemValueRHS: Schema.NonEmptyString,
});

/** Parse a Gradebook score-scale entity. */
export const parseOneRosterV1p2ScoreScale: RootParser<OneRosterV1p2ScoreScale> = entityParser(
  Schema.Struct({
    ...entityFields,
    title: Schema.NonEmptyString,
    type: Schema.NonEmptyString,
    class: reference("class"),
    scoreScaleValue: Schema.Array(scaleValue).check(Schema.isNonEmpty()),
    course: Schema.optionalKey(reference("course")),
  }),
);

import * as Schema from "effect/Schema";
import type { OneRosterV1p2EntityBase, RootParser } from "./entity.js";
import { entityFields, entityParser, finiteNumber } from "./entity-schema.js";

/** A Gradebook category entity. */
export interface OneRosterV1p2Category extends OneRosterV1p2EntityBase {
  readonly title: string;
  readonly weight?: number;
}

/** Parse a Gradebook category entity. */
export const parseOneRosterV1p2Category: RootParser<OneRosterV1p2Category> = entityParser(
  Schema.Struct({
    ...entityFields,
    title: Schema.NonEmptyString,
    weight: Schema.optionalKey(finiteNumber),
  }),
);

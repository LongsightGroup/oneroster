import type { Diagnostics } from "./primitive.js";
import * as Schema from "effect/Schema";
import type { Result } from "../../result.js";
import type { OneRosterV1p1EntityBase } from "./entity.js";
import { parser, entityFields } from "./entity-schema.js";

/** A resource associated with a Course or Class. */
export interface OneRosterV1p1Resource extends OneRosterV1p1EntityBase {
  readonly title?: string;
  readonly roles?: ReadonlyArray<string>;
  readonly importance?: string;
  readonly vendorResourceId: string;
  readonly vendorId?: string;
  readonly applicationId?: string;
}

const decodeResource = parser(
  Schema.Struct({
    ...entityFields,
    vendorResourceId: Schema.NonEmptyString,
    title: Schema.optionalKey(Schema.NonEmptyString),
    roles: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
    importance: Schema.optionalKey(Schema.NonEmptyString),
    vendorId: Schema.optionalKey(Schema.NonEmptyString),
    applicationId: Schema.optionalKey(Schema.NonEmptyString),
  }),
);

/** Parse a Resource. */
export function parseOneRosterV1p1Resource(
  input: unknown,
  path = "$",
): Result<OneRosterV1p1Resource, Diagnostics> {
  return decodeResource(input, path);
}

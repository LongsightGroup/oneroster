import * as Schema from "effect/Schema";
import { createPayloadSchema, payloadArray } from "../../rest/payload-schema.js";
import { ok, err } from "../../result.js";
import { parseStatusAt } from "./entity.js";
import {
  diagnostic,
  parseOneRosterV1p1DateTimeAt,
  parseOneRosterV1p1MetadataAt,
  parseOneRosterV1p1SourcedIdAt,
  parseOneRosterV1p1TokenAt,
  parseOneRosterV1p1BooleanAt,
  parseOneRosterV1p1DateAt,
  parseOneRosterV1p1NumberAt,
} from "./primitive.js";

/** The 1.1 compatibility binding ignores unrecognized extension properties. */
export const { field, parser } = createPayloadSchema(
  "ignore",
  (path, key) => `${path}.${key}`,
  diagnostic,
  (path) => diagnostic("payload.invalid_value", path, "Unexpected property."),
);

/** Timestamp accepting 1.1 timezone offsets. */
export const instant = field(parseOneRosterV1p1DateTimeAt);

/** Common fields in diagnostic order. */
export const entityFields = {
  sourcedId: field(parseOneRosterV1p1SourcedIdAt),
  status: field(parseStatusAt),
  dateLastModified: instant,
  metadata: Schema.optionalKey(field(parseOneRosterV1p1MetadataAt)),
};
/** OneRoster calendar date. */
export const date = field(parseOneRosterV1p1DateAt);

/** Boolean wire token. */
export const booleanToken = field(parseOneRosterV1p1BooleanAt);

/** Finite gradebook number. */
export const finiteNumber = field(parseOneRosterV1p1NumberAt);

/** Closed 1.1 vocabulary. */
export function token<T extends string>(...tokens: ReadonlyArray<T>) {
  return field((input, path) => parseOneRosterV1p1TokenAt(input, path, tokens));
}

const parseReference = parser(
  Schema.Struct({
    href: Schema.NonEmptyString,
    sourcedId: Schema.NonEmptyString,
    type: Schema.NonEmptyString,
  }),
);

/** A typed relationship with a possibly relative href. */
export function reference<T extends string>(type: T) {
  return field((input, path) => {
    const parsed = parseReference(input, path);
    if (parsed._tag === "err") return parsed;
    return parsed.value.type === type
      ? ok({ ...parsed.value, type })
      : err([
          diagnostic(
            "payload.invalid_value",
            path,
            "The reference type does not match the expected entity.",
          ),
        ]);
  });
}
/** Compatibility references allow an empty list. */
export function references<T extends string>(type: T) {
  return payloadArray(reference(type), "Expected a reference array.", "payload.invalid_value");
}

import type { Result } from "../../result.js";
import * as Schema from "effect/Schema";
import { createPayloadSchema } from "../../rest/payload-schema.js";
import {
  createOneRosterV1p2PayloadDiagnostic,
  oneRosterV1p2PropertyPath,
  parseOneRosterV1p2MetadataAt,
  type OneRosterV1p2PayloadDiagnostic,
} from "./json-value.js";
import {
  parseOneRosterV1p2BooleanTokenAt,
  parseOneRosterV1p2DateAt,
  parseOneRosterV1p2DateTimeAt,
  parseOneRosterV1p2FixedTokenAt,
  parseOneRosterV1p2KnownOrExtensionTokenAt,
  parseOneRosterV1p2LifecycleStatusAt,
  parseOneRosterV1p2NumberAt,
  parseOneRosterV1p2SourcedIdAt,
  parseOneRosterV1p2UriAt,
} from "./primitive.js";
import { parseOneRosterV1p2ReferenceAt, type OneRosterV1p2ReferenceType } from "./reference.js";

type Diagnostics = ReadonlyArray<OneRosterV1p2PayloadDiagnostic>;

/** Strict envelopes and fields share the 1.2 diagnostic format. */
export const { field, parser: payloadParser } = createPayloadSchema(
  "error",
  oneRosterV1p2PropertyPath,
  createOneRosterV1p2PayloadDiagnostic,
  (path) =>
    createOneRosterV1p2PayloadDiagnostic(
      "payload.unknown_property",
      path,
      "The property is not part of the OneRoster information model.",
    ),
);
/** Canonical UTC instant used by entity timestamps and assignment dates. */
export const utcInstant = field(parseOneRosterV1p2DateTimeAt);
/** Finite JSON number with the same diagnostic for non-numeric and non-finite inputs. */
export const finiteNumber = field(parseOneRosterV1p2NumberAt);

/** Common 1.2 fields in their diagnostic precedence order. */
export const entityFields = {
  sourcedId: field(parseOneRosterV1p2SourcedIdAt),
  status: field(parseOneRosterV1p2LifecycleStatusAt),
  dateLastModified: utcInstant,
  metadata: Schema.optionalKey(field(parseOneRosterV1p2MetadataAt)),
};

/** Calendar date with OneRoster lexical and calendar checks. */
export const calendarDate = field(parseOneRosterV1p2DateAt);
/** An absolute URI with the original spelling preserved. */
export const uri = field(parseOneRosterV1p2UriAt);
/** The REST binding represents booleans as string tokens. */
export const booleanToken = field(parseOneRosterV1p2BooleanTokenAt);

/** Validate a reference to a specific entity type. */
export function reference<T extends OneRosterV1p2ReferenceType>(type: T) {
  return field((input, path) => parseOneRosterV1p2ReferenceAt(input, type, path));
}

/** Accept only the specified vocabulary. */
export function fixedToken<T extends string>(...tokens: ReadonlyArray<T>) {
  return field((input, path) => parseOneRosterV1p2FixedTokenAt(input, path, tokens));
}

/** Accept a known vocabulary value or an explicit extension token. */
export function extensibleToken<T extends string>(...tokens: ReadonlyArray<T>) {
  return field((input, path) => parseOneRosterV1p2KnownOrExtensionTokenAt(input, path, tokens));
}

/** Compile the structural decoder once and return the public synchronous result contract. */
export function entityParser<S extends Schema.ConstraintDecoder<unknown>>(
  schema: S,
): (input: unknown) => Result<S["Type"], Diagnostics> {
  const parse = payloadParser(schema);
  return (input) => parse(input, "$");
}

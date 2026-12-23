import * as Schema from "effect/Schema";
import { err, ok } from "../../result.js";
import { createPayloadSchema, payloadArray } from "../../rest/payload-schema.js";
import {
  createOneRosterV1p2PayloadDiagnostic as diagnostic,
  type OneRosterV1p2PayloadParser,
} from "../model/json-value.js";

const { parser, field } = createPayloadSchema(
  "error",
  (path, key) => `${path}.${key}`,
  diagnostic,
  (path) =>
    diagnostic("payload.unknown_property", path, "The property is not part of a GUID pair set."),
);
const isPair = Schema.is(
  Schema.Struct({ suppliedSourcedId: Schema.String, allocatedSourcedId: Schema.String }),
);
const pair = field((input, path) =>
  isPair(input)
    ? ok(undefined)
    : err([
        diagnostic(
          "payload.missing_property",
          path,
          "A GUID pair must contain supplied and allocated sourced IDs.",
        ),
      ]),
);
const decodePairs = parser(payloadArray(pair, "Expected a GUID pair array."));
const decodeSet = parser(
  Schema.Struct({
    sourcedIdPairs: Schema.optionalKey(
      field((input, path) => (input === undefined ? ok(undefined) : decodePairs(input, path))),
    ),
  }),
);

/** Parse the optional GUID-pair response metadata returned by Gradebook writes. */
export const parseOneRosterV1p2GuidPairSet: OneRosterV1p2PayloadParser<void> = (input, path) => {
  const result = decodeSet(input, path);
  if (result._tag === "ok") return ok(undefined);
  if (result.error[0]?.path === path)
    return err([diagnostic("payload.invalid_type", path, "Expected a GUID pair set object.")]);
  return result;
};

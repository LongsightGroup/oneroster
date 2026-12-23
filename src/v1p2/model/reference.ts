import * as Schema from "effect/Schema";
import { createPayloadSchema } from "../../rest/payload-schema.js";
import { ok, type Result } from "../../result.js";
import {
  createOneRosterV1p2PayloadDiagnostic,
  type OneRosterV1p2PayloadDiagnostic,
} from "./json-value.js";

import {
  parseOneRosterV1p2FixedTokenAt,
  parseOneRosterV1p2SourcedId,
  parseOneRosterV1p2UriAt,
  type OneRosterV1p2SourcedId,
  type OneRosterV1p2Uri,
} from "./primitive.js";

/** The reference target vocabularies used by the v1.2 service models. */
export type OneRosterV1p2ReferenceType =
  | "academicSession"
  | "assessmentLineItem"
  | "category"
  | "class"
  | "course"
  | "enrollment"
  | "lineItem"
  | "org"
  | "resource"
  | "scoreScale"
  | "user";

/** A typed GUID reference in a OneRoster 1.2 JSON payload. */
export interface OneRosterV1p2Reference<
  TType extends OneRosterV1p2ReferenceType = OneRosterV1p2ReferenceType,
> {
  readonly href: OneRosterV1p2Uri;
  readonly sourcedId: OneRosterV1p2SourcedId;
  readonly type: TType;
}

type Diagnostics = ReadonlyArray<OneRosterV1p2PayloadDiagnostic>;

const { field, parser } = createPayloadSchema(
  "error",
  (path, key) => `${path}.${key}`,
  createOneRosterV1p2PayloadDiagnostic,
  (path) =>
    createOneRosterV1p2PayloadDiagnostic(
      "payload.unknown_property",
      path,
      "A reference contains an unknown property.",
    ),
);
const decodeReference = parser(
  Schema.Struct({
    href: field(parseOneRosterV1p2UriAt),
    sourcedId: field(parseOneRosterV1p2SourcedId),
    type: Schema.Unknown,
  }),
);

/** Parse a reference whose target type is known by the owning field. */
export function parseOneRosterV1p2ReferenceAt<TType extends OneRosterV1p2ReferenceType>(
  input: unknown,
  expectedType: TType,
  path: string,
): Result<OneRosterV1p2Reference<TType>, Diagnostics> {
  const decoded = decodeReference(input, path);
  if (decoded._tag === "err") return decoded;
  const { href, sourcedId, type } = decoded.value;
  const target = parseOneRosterV1p2FixedTokenAt(type, `${path}.type`, [expectedType]);
  return target._tag === "err" ? target : ok({ href, sourcedId, type: target.value });
}

/** Parse a typed reference from an unknown JSON value. */
export function parseOneRosterV1p2Reference<TType extends OneRosterV1p2ReferenceType>(
  input: unknown,
  expectedType: TType,
): Result<OneRosterV1p2Reference<TType>, Diagnostics> {
  return parseOneRosterV1p2ReferenceAt(input, expectedType, "$");
}

import * as Schema from "effect/Schema";
import type { Result } from "../../result.js";
import type { OneRosterV1p1EntityBase } from "./entity.js";
import type { OneRosterV1p1Reference } from "./references.js";
import type { OneRosterV1p1ExtensionToken, Diagnostics } from "./primitive.js";
import { parser, entityFields, token, reference, references } from "./entity-schema.js";

/** An organization or school. */
export interface OneRosterV1p1Org extends OneRosterV1p1EntityBase {
  readonly name: string;
  readonly type: OneRosterV1p1OrgType;
  readonly identifier?: string;
  readonly parent?: OneRosterV1p1Reference<"org">;
  readonly children?: ReadonlyArray<OneRosterV1p1Reference<"org">>;
}

/** Organization types defined by OneRoster 1.1. */
export type OneRosterV1p1OrgType =
  | "department"
  | "district"
  | "local"
  | "national"
  | "school"
  | "state"
  | OneRosterV1p1ExtensionToken;

const decodeOrg = parser(
  Schema.Struct({
    ...entityFields,
    name: Schema.NonEmptyString,
    type: token("department", "district", "local", "national", "school", "state"),
    identifier: Schema.optionalKey(Schema.NonEmptyString),
    parent: Schema.optionalKey(reference("org")),
    children: Schema.optionalKey(references("org")),
  }),
);

/** Parse an organization. */
export function parseOneRosterV1p1Org(
  input: unknown,
  path = "$",
): Result<OneRosterV1p1Org, Diagnostics> {
  return decodeOrg(input, path);
}

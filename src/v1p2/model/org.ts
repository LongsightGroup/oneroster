import * as Schema from "effect/Schema";
import type { OneRosterV1p2EntityBase, RootParser } from "./entity.js";
import type { OneRosterV1p2ExtensionToken } from "./primitive.js";
import type { OneRosterV1p2OrgReference } from "./references.js";
import { entityFields, entityParser, reference, extensibleToken } from "./entity-schema.js";

/** An organization or school entity. */
export interface OneRosterV1p2Org extends OneRosterV1p2EntityBase {
  readonly name: string;
  readonly type: OneRosterV1p2OrgType;
  readonly identifier: string;
  readonly parent?: OneRosterV1p2OrgReference;
  readonly children?: ReadonlyArray<OneRosterV1p2OrgReference>;
}

/** An extensible organization type. */
export type OneRosterV1p2OrgType =
  | "department"
  | "district"
  | "local"
  | "national"
  | "school"
  | "state"
  | OneRosterV1p2ExtensionToken;

/** Parse an organization entity. */
export const parseOneRosterV1p2Org: RootParser<OneRosterV1p2Org> = entityParser(
  Schema.Struct({
    ...entityFields,
    name: Schema.NonEmptyString,
    type: extensibleToken("department", "district", "local", "national", "school", "state"),
    identifier: Schema.NonEmptyString,
    parent: Schema.optionalKey(reference("org")),
    children: Schema.optionalKey(Schema.Array(reference("org"))),
  }),
);

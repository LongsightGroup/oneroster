import * as Schema from "effect/Schema";
import type { OneRosterV1p2EntityBase, RootParser } from "./entity.js";
import { entityFields, entityParser, fixedToken, extensibleToken } from "./entity-schema.js";
import type { OneRosterV1p2ExtensionToken } from "./primitive.js";

/** A role vocabulary token on a Resources service resource. */
export type OneRosterV1p2ResourceRole =
  | "administrator"
  | "aide"
  | "guardian"
  | "parent"
  | "proctor"
  | "relative"
  | "student"
  | "teacher"
  | OneRosterV1p2ExtensionToken;

/** The resource importance vocabulary. */
export type OneRosterV1p2ResourceImportance = "primary" | "secondary";

/** A Resources service resource entity. */
export interface OneRosterV1p2Resource extends OneRosterV1p2EntityBase {
  readonly vendorResourceId: string;
  readonly title?: string;
  readonly roles?: ReadonlyArray<OneRosterV1p2ResourceRole>;
  readonly importance?: OneRosterV1p2ResourceImportance;
  readonly vendorId?: string;
  readonly applicationId?: string;
}

const resourceRole = extensibleToken(
  "administrator",
  "aide",
  "guardian",
  "parent",
  "proctor",
  "relative",
  "student",
  "teacher",
);

/** Parse a resource entity. */
export const parseOneRosterV1p2Resource: RootParser<OneRosterV1p2Resource> = entityParser(
  Schema.Struct({
    ...entityFields,
    vendorResourceId: Schema.NonEmptyString,
    title: Schema.optionalKey(Schema.NonEmptyString),
    roles: Schema.optionalKey(Schema.Array(resourceRole)),
    importance: Schema.optionalKey(fixedToken("primary", "secondary")),
    vendorId: Schema.optionalKey(Schema.NonEmptyString),
    applicationId: Schema.optionalKey(Schema.NonEmptyString),
  }),
);

import { payloadArray } from "../../rest/payload-schema.js";
import * as Schema from "effect/Schema";
import { ok, type Result } from "../../result.js";
import type { OneRosterV1p1EntityBase } from "./entity.js";
import type { OneRosterV1p1Reference } from "./references.js";
import type { OneRosterV1p1ExtensionToken, Diagnostics } from "./primitive.js";
import { parser, entityFields, token, booleanToken, references } from "./entity-schema.js";

/** User roles defined by OneRoster 1.1. */
export type OneRosterV1p1RoleType =
  | "aide"
  | "administrator"
  | "guardian"
  | "parent"
  | "proctor"
  | "relative"
  | "student"
  | "teacher"
  | OneRosterV1p1ExtensionToken;

/** A user identifier from an external identity system. */
export interface OneRosterV1p1UserId {
  readonly type: string;
  readonly identifier: string;
}

/** A role and organization assignment on a v1.1 User. */
export interface OneRosterV1p1UserRole {
  readonly role: OneRosterV1p1RoleType;
  readonly orgs: ReadonlyArray<OneRosterV1p1Reference<"org">>;
}

/** A User, including v1.1's singular role and plural orgs fields. */
export interface OneRosterV1p1User extends OneRosterV1p1EntityBase {
  readonly username: string;
  readonly userIds?: ReadonlyArray<OneRosterV1p1UserId>;
  readonly enabledUser: "true" | "false";
  readonly givenName: string;
  readonly familyName: string;
  readonly middleName?: string;
  readonly role: OneRosterV1p1UserRole;
  readonly identifier?: string;
  readonly email?: string;
  readonly sms?: string;
  readonly phone?: string;
  readonly agents?: ReadonlyArray<OneRosterV1p1Reference<"user">>;
  readonly grades?: ReadonlyArray<string>;
  readonly password?: string;
}

const decodeUser = parser(
  Schema.Struct({
    ...entityFields,
    username: Schema.NonEmptyString,
    enabledUser: booleanToken,
    givenName: Schema.NonEmptyString,
    familyName: Schema.NonEmptyString,
    role: token(
      "aide",
      "administrator",
      "guardian",
      "parent",
      "proctor",
      "relative",
      "student",
      "teacher",
    ),
    orgs: references("org"),
    userIds: Schema.optionalKey(
      payloadArray(
        Schema.Struct({ type: Schema.NonEmptyString, identifier: Schema.NonEmptyString }),
        "Expected a userIds array.",
        "payload.invalid_value",
      ),
    ),
    middleName: Schema.optionalKey(Schema.NonEmptyString),
    identifier: Schema.optionalKey(Schema.NonEmptyString),
    email: Schema.optionalKey(Schema.NonEmptyString),
    sms: Schema.optionalKey(Schema.NonEmptyString),
    phone: Schema.optionalKey(Schema.NonEmptyString),
    agents: Schema.optionalKey(references("user")),
    grades: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
    password: Schema.optionalKey(Schema.NonEmptyString),
  }),
);

/** Parse a User. */
export function parseOneRosterV1p1User(
  input: unknown,
  path = "$",
): Result<OneRosterV1p1User, Diagnostics> {
  const result = decodeUser(input, path);
  if (result._tag === "err") return result;
  const { role, orgs, ...values } = result.value;
  return ok({ ...values, role: { role, orgs } });
}

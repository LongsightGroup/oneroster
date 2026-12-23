import * as Schema from "effect/Schema";
import type { OneRosterV1p2EntityBase, RootParser } from "./entity.js";
import type {
  OneRosterV1p2Date,
  OneRosterV1p2Uri,
  OneRosterV1p2ExtensionToken,
} from "./primitive.js";
import type {
  OneRosterV1p2OrgReference,
  OneRosterV1p2ResourceReference,
  OneRosterV1p2UserReference,
} from "./references.js";
import {
  entityFields,
  entityParser,
  reference,
  booleanToken,
  calendarDate,
  uri,
  fixedToken,
  extensibleToken,
} from "./entity-schema.js";

export type OneRosterV1p2RoleType =
  | "aide"
  | "counselor"
  | "districtAdministrator"
  | "guardian"
  | "parent"
  | "principal"
  | "proctor"
  | "relative"
  | "siteAdministrator"
  | "student"
  | "systemAdministrator"
  | "teacher"
  | OneRosterV1p2ExtensionToken;
/** A profile credential associated with a user profile. */
export interface OneRosterV1p2Credential {
  readonly type: string;
  readonly username: string;
  readonly password?: string;
}

/** A user identifier from an external identity system. */
export interface OneRosterV1p2UserId {
  readonly type: string;
  readonly identifier: string;
}

/** A system/application profile associated with a user. */
export interface OneRosterV1p2UserProfile {
  readonly profileId: OneRosterV1p2Uri;
  readonly profileType: string;
  readonly vendorId: string;
  readonly applicationId?: string;
  readonly description?: string;
  readonly credentials?: ReadonlyArray<OneRosterV1p2Credential>;
}

/** A role/org tuple associated with a user. */
export interface OneRosterV1p2Role {
  readonly roleType: "primary" | "secondary";
  readonly role: OneRosterV1p2RoleType;
  readonly org: OneRosterV1p2OrgReference;
  readonly userProfile?: OneRosterV1p2Uri;
  readonly beginDate?: OneRosterV1p2Date;
  readonly endDate?: OneRosterV1p2Date;
}
/** A user entity. */
export interface OneRosterV1p2User extends OneRosterV1p2EntityBase {
  readonly enabledUser: "true" | "false";
  readonly givenName: string;
  readonly familyName: string;
  readonly roles: ReadonlyArray<OneRosterV1p2Role>;
  readonly userMasterIdentifier?: string;
  readonly username?: string;
  readonly userIds?: ReadonlyArray<OneRosterV1p2UserId>;
  readonly middleName?: string;
  readonly preferredFirstName?: string;
  readonly preferredMiddleName?: string;
  readonly preferredLastName?: string;
  readonly pronouns?: string;
  readonly userProfiles?: ReadonlyArray<OneRosterV1p2UserProfile>;
  readonly primaryOrg?: OneRosterV1p2OrgReference;
  readonly identifier?: string;
  readonly email?: string;
  readonly sms?: string;
  readonly phone?: string;
  readonly agents?: ReadonlyArray<OneRosterV1p2UserReference>;
  readonly grades?: ReadonlyArray<string>;
  readonly password?: string;
  readonly resources?: ReadonlyArray<OneRosterV1p2ResourceReference>;
}

const credential = Schema.Struct({
  type: Schema.NonEmptyString,
  username: Schema.NonEmptyString,
  password: Schema.optionalKey(Schema.NonEmptyString),
});
const userId = Schema.Struct({ type: Schema.NonEmptyString, identifier: Schema.NonEmptyString });
const profile = Schema.Struct({
  profileId: uri,
  profileType: Schema.NonEmptyString,
  vendorId: Schema.NonEmptyString,
  applicationId: Schema.optionalKey(Schema.NonEmptyString),
  description: Schema.optionalKey(Schema.NonEmptyString),
  credentials: Schema.optionalKey(Schema.Array(credential)),
});
const role = Schema.Struct({
  roleType: fixedToken("primary", "secondary"),
  role: extensibleToken(
    "aide",
    "counselor",
    "districtAdministrator",
    "guardian",
    "parent",
    "principal",
    "proctor",
    "relative",
    "siteAdministrator",
    "student",
    "systemAdministrator",
    "teacher",
  ),
  org: reference("org"),
  userProfile: Schema.optionalKey(uri),
  beginDate: Schema.optionalKey(calendarDate),
  endDate: Schema.optionalKey(calendarDate),
});

/** Parse a user entity. */
export const parseOneRosterV1p2User: RootParser<OneRosterV1p2User> = entityParser(
  Schema.Struct({
    ...entityFields,
    enabledUser: booleanToken,
    givenName: Schema.NonEmptyString,
    familyName: Schema.NonEmptyString,
    roles: Schema.Array(role).check(Schema.isNonEmpty()),
    userMasterIdentifier: Schema.optionalKey(Schema.NonEmptyString),
    username: Schema.optionalKey(Schema.NonEmptyString),
    middleName: Schema.optionalKey(Schema.NonEmptyString),
    preferredFirstName: Schema.optionalKey(Schema.NonEmptyString),
    preferredMiddleName: Schema.optionalKey(Schema.NonEmptyString),
    preferredLastName: Schema.optionalKey(Schema.NonEmptyString),
    pronouns: Schema.optionalKey(Schema.NonEmptyString),
    identifier: Schema.optionalKey(Schema.NonEmptyString),
    email: Schema.optionalKey(Schema.NonEmptyString),
    sms: Schema.optionalKey(Schema.NonEmptyString),
    phone: Schema.optionalKey(Schema.NonEmptyString),
    password: Schema.optionalKey(Schema.NonEmptyString),
    userIds: Schema.optionalKey(Schema.Array(userId)),
    userProfiles: Schema.optionalKey(Schema.Array(profile)),
    primaryOrg: Schema.optionalKey(reference("org")),
    agents: Schema.optionalKey(Schema.Array(reference("user"))),
    grades: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
    resources: Schema.optionalKey(Schema.Array(reference("resource"))),
  }),
);

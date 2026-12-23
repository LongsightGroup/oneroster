import * as Schema from "effect/Schema";
import type { OneRosterV1p2EntityBase, RootParser } from "./entity.js";
import type { OneRosterV1p2Date, OneRosterV1p2ExtensionToken } from "./primitive.js";
import type {
  OneRosterV1p2ClassReference,
  OneRosterV1p2OrgReference,
  OneRosterV1p2UserReference,
} from "./references.js";
import {
  entityFields,
  entityParser,
  reference,
  booleanToken,
  calendarDate,
  extensibleToken,
} from "./entity-schema.js";

/** An extensible enrollment role in the v1.2 Rostering service. */
export type OneRosterV1p2EnrollmentRole =
  | "administrator"
  | "proctor"
  | "student"
  | "teacher"
  | OneRosterV1p2ExtensionToken;
/** An enrollment entity. */
export interface OneRosterV1p2Enrollment extends OneRosterV1p2EntityBase {
  readonly user: OneRosterV1p2UserReference;
  readonly class: OneRosterV1p2ClassReference;
  readonly school: OneRosterV1p2OrgReference;
  readonly role: OneRosterV1p2EnrollmentRole;
  readonly primary: "true" | "false";
  readonly beginDate?: OneRosterV1p2Date;
  readonly endDate?: OneRosterV1p2Date;
}

/** Parse an enrollment entity. */
export const parseOneRosterV1p2Enrollment: RootParser<OneRosterV1p2Enrollment> = entityParser(
  Schema.Struct({
    ...entityFields,
    user: reference("user"),
    class: reference("class"),
    school: reference("org"),
    role: extensibleToken("administrator", "proctor", "student", "teacher"),
    primary: booleanToken,
    beginDate: Schema.optionalKey(calendarDate),
    endDate: Schema.optionalKey(calendarDate),
  }),
);

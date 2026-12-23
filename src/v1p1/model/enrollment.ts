import * as Schema from "effect/Schema";
import type { Result } from "../../result.js";
import type { OneRosterV1p1EntityBase } from "./entity.js";
import type { OneRosterV1p1Reference } from "./references.js";
import type { OneRosterV1p1Date, Diagnostics } from "./primitive.js";
import { parser, entityFields, token, date, booleanToken, reference } from "./entity-schema.js";

/** An enrollment relationship. */
export interface OneRosterV1p1Enrollment extends OneRosterV1p1EntityBase {
  readonly user: OneRosterV1p1Reference<"user">;
  readonly class: OneRosterV1p1Reference<"class">;
  readonly school: OneRosterV1p1Reference<"org">;
  readonly role: OneRosterV1p1EnrollmentRole;
  readonly primary?: "true" | "false";
  readonly beginDate?: OneRosterV1p1Date;
  readonly endDate?: OneRosterV1p1Date;
}

/** Enrollment roles defined by the v1.1 final revision. */
export type OneRosterV1p1EnrollmentRole = "administrator" | "proctor" | "student" | "teacher";

const decodeEnrollment = parser(
  Schema.Struct({
    ...entityFields,
    user: reference("user"),
    class: reference("class"),
    school: reference("org"),
    role: token("administrator", "proctor", "student", "teacher"),
    primary: Schema.optionalKey(booleanToken),
    beginDate: Schema.optionalKey(date),
    endDate: Schema.optionalKey(date),
  }),
);

/** Parse an enrollment. */
export function parseOneRosterV1p1Enrollment(
  input: unknown,
  path = "$",
): Result<OneRosterV1p1Enrollment, Diagnostics> {
  return decodeEnrollment(input, path);
}

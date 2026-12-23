import * as Schema from "effect/Schema";
import type { Result } from "../../result.js";
import type { OneRosterV1p1EntityBase } from "./entity.js";
import type { OneRosterV1p1Reference } from "./references.js";
import type { OneRosterV1p1Date, OneRosterV1p1ExtensionToken, Diagnostics } from "./primitive.js";
import { parser, entityFields, token, date, reference, references } from "./entity-schema.js";

/** Academic-session types defined by OneRoster 1.1. */
export type OneRosterV1p1AcademicSessionType =
  | "gradingPeriod"
  | "semester"
  | "schoolYear"
  | "term"
  | OneRosterV1p1ExtensionToken;

/** An academic session, term, semester, school year, or grading period. */
export interface OneRosterV1p1AcademicSession extends OneRosterV1p1EntityBase {
  readonly title: string;
  readonly startDate: OneRosterV1p1Date;
  readonly endDate: OneRosterV1p1Date;
  readonly type: OneRosterV1p1AcademicSessionType;
  readonly schoolYear: string;
  readonly parent?: OneRosterV1p1Reference<"academicSession">;
  readonly children?: ReadonlyArray<OneRosterV1p1Reference<"academicSession">>;
}

const decodeAcademicSession = parser(
  Schema.Struct({
    ...entityFields,
    title: Schema.NonEmptyString,
    startDate: date,
    endDate: date,
    type: token("gradingPeriod", "semester", "schoolYear", "term"),
    schoolYear: Schema.NonEmptyString,
    parent: Schema.optionalKey(reference("academicSession")),
    children: Schema.optionalKey(references("academicSession")),
  }),
);

/** Parse an academic session. */
export function parseOneRosterV1p1AcademicSession(
  input: unknown,
  path = "$",
): Result<OneRosterV1p1AcademicSession, Diagnostics> {
  return decodeAcademicSession(input, path);
}

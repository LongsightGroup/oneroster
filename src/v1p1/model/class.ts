import * as Schema from "effect/Schema";
import type { Result } from "../../result.js";
import type { OneRosterV1p1EntityBase } from "./entity.js";
import type { OneRosterV1p1Reference } from "./references.js";
import type { OneRosterV1p1ExtensionToken, Diagnostics } from "./primitive.js";
import { parser, entityFields, token, reference, references } from "./entity-schema.js";

/** A class section. */
export interface OneRosterV1p1Class extends OneRosterV1p1EntityBase {
  readonly title: string;
  readonly classCode?: string;
  readonly classType?: OneRosterV1p1ClassType;
  readonly location?: string;
  readonly grades?: ReadonlyArray<string>;
  readonly subjects?: ReadonlyArray<string>;
  readonly course: OneRosterV1p1Reference<"course">;
  readonly school: OneRosterV1p1Reference<"org">;
  readonly terms: ReadonlyArray<OneRosterV1p1Reference<"academicSession">>;
  readonly subjectCodes?: ReadonlyArray<string>;
  readonly periods?: ReadonlyArray<string>;
  readonly resources?: ReadonlyArray<OneRosterV1p1Reference<"resource">>;
}

/** Class types defined by OneRoster 1.1. */
export type OneRosterV1p1ClassType = "homeroom" | "scheduled" | OneRosterV1p1ExtensionToken;

const decodeClass = parser(
  Schema.Struct({
    ...entityFields,
    title: Schema.NonEmptyString,
    course: reference("course"),
    school: reference("org"),
    terms: references("academicSession"),
    classCode: Schema.optionalKey(Schema.NonEmptyString),
    classType: Schema.optionalKey(token("homeroom", "scheduled")),
    location: Schema.optionalKey(Schema.NonEmptyString),
    grades: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
    subjects: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
    subjectCodes: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
    periods: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
    resources: Schema.optionalKey(references("resource")),
  }),
);

/** Parse a class. */
export function parseOneRosterV1p1Class(
  input: unknown,
  path = "$",
): Result<OneRosterV1p1Class, Diagnostics> {
  return decodeClass(input, path);
}

import type { Diagnostics } from "./primitive.js";
import * as Schema from "effect/Schema";
import type { Result } from "../../result.js";
import type { OneRosterV1p1EntityBase } from "./entity.js";
import type { OneRosterV1p1Reference } from "./references.js";
import { parser, entityFields, reference, references } from "./entity-schema.js";

/** A course. */
export interface OneRosterV1p1Course extends OneRosterV1p1EntityBase {
  readonly title: string;
  readonly schoolYear?: OneRosterV1p1Reference<"academicSession">;
  readonly courseCode: string;
  readonly grades?: ReadonlyArray<string>;
  readonly subjects?: ReadonlyArray<string>;
  readonly org?: OneRosterV1p1Reference<"org">;
  readonly subjectCodes?: ReadonlyArray<string>;
  readonly resources?: ReadonlyArray<OneRosterV1p1Reference<"resource">>;
}

const decodeCourse = parser(
  Schema.Struct({
    ...entityFields,
    title: Schema.NonEmptyString,
    courseCode: Schema.NonEmptyString,
    schoolYear: Schema.optionalKey(reference("academicSession")),
    grades: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
    subjects: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
    org: Schema.optionalKey(reference("org")),
    subjectCodes: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
    resources: Schema.optionalKey(references("resource")),
  }),
);

/** Parse a course. */
export function parseOneRosterV1p1Course(
  input: unknown,
  path = "$",
): Result<OneRosterV1p1Course, Diagnostics> {
  return decodeCourse(input, path);
}

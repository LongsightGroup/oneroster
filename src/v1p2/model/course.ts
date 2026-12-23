import * as Schema from "effect/Schema";
import type { OneRosterV1p2EntityBase, RootParser } from "./entity.js";
import type {
  OneRosterV1p2AcademicSessionReference,
  OneRosterV1p2OrgReference,
  OneRosterV1p2ResourceReference,
} from "./references.js";
import { entityFields, entityParser, reference } from "./entity-schema.js";

/** A course entity. */
export interface OneRosterV1p2Course extends OneRosterV1p2EntityBase {
  readonly title: string;
  readonly courseCode: string;
  readonly schoolYear?: OneRosterV1p2AcademicSessionReference;
  readonly grades?: ReadonlyArray<string>;
  readonly subjects?: ReadonlyArray<string>;
  readonly org?: OneRosterV1p2OrgReference;
  readonly subjectCodes?: ReadonlyArray<string>;
  readonly resources?: ReadonlyArray<OneRosterV1p2ResourceReference>;
}

/** Parse a course entity. */
export const parseOneRosterV1p2Course: RootParser<OneRosterV1p2Course> = entityParser(
  Schema.Struct({
    ...entityFields,
    title: Schema.NonEmptyString,
    courseCode: Schema.NonEmptyString,
    schoolYear: Schema.optionalKey(reference("academicSession")),
    grades: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
    subjects: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
    org: Schema.optionalKey(reference("org")),
    subjectCodes: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
    resources: Schema.optionalKey(Schema.Array(reference("resource"))),
  }),
);

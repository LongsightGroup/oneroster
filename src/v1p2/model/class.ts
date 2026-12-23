import * as Schema from "effect/Schema";
import type { OneRosterV1p2EntityBase, RootParser } from "./entity.js";
import type { OneRosterV1p2ExtensionToken } from "./primitive.js";
import type {
  OneRosterV1p2AcademicSessionReference,
  OneRosterV1p2CourseReference,
  OneRosterV1p2OrgReference,
  OneRosterV1p2ResourceReference,
} from "./references.js";
import { entityFields, entityParser, reference, extensibleToken } from "./entity-schema.js";

/** A class-type vocabulary token in the v1.2 Rostering service. */
export type OneRosterV1p2ClassType = "homeroom" | "scheduled" | OneRosterV1p2ExtensionToken;
/** A class entity. */
export interface OneRosterV1p2Class extends OneRosterV1p2EntityBase {
  readonly title: string;
  readonly classCode?: string;
  readonly classType?: OneRosterV1p2ClassType;
  readonly location?: string;
  readonly grades?: ReadonlyArray<string>;
  readonly subjects?: ReadonlyArray<string>;
  readonly course: OneRosterV1p2CourseReference;
  readonly school: OneRosterV1p2OrgReference;
  readonly terms: ReadonlyArray<OneRosterV1p2AcademicSessionReference>;
  readonly subjectCodes?: ReadonlyArray<string>;
  readonly periods?: ReadonlyArray<string>;
  readonly resources?: ReadonlyArray<OneRosterV1p2ResourceReference>;
}

/** Parse a class entity. */
export const parseOneRosterV1p2Class: RootParser<OneRosterV1p2Class> = entityParser(
  Schema.Struct({
    ...entityFields,
    title: Schema.NonEmptyString,
    classCode: Schema.optionalKey(Schema.NonEmptyString),
    classType: Schema.optionalKey(extensibleToken("homeroom", "scheduled")),
    location: Schema.optionalKey(Schema.NonEmptyString),
    grades: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
    subjects: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
    course: reference("course"),
    school: reference("org"),
    terms: Schema.Array(reference("academicSession")).check(Schema.isNonEmpty()),
    subjectCodes: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
    periods: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
    resources: Schema.optionalKey(Schema.Array(reference("resource"))),
  }),
);

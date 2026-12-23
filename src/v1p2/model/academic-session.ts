import * as Schema from "effect/Schema";
import type { OneRosterV1p2EntityBase, RootParser } from "./entity.js";
import type { OneRosterV1p2Date, OneRosterV1p2ExtensionToken } from "./primitive.js";
import type { OneRosterV1p2AcademicSessionReference } from "./references.js";
import {
  entityFields,
  entityParser,
  reference,
  calendarDate,
  extensibleToken,
} from "./entity-schema.js";

/** An academic-session vocabulary token in the v1.2 Rostering service. */
export type OneRosterV1p2AcademicSessionType =
  | "gradingPeriod"
  | "semester"
  | "schoolYear"
  | "term"
  | OneRosterV1p2ExtensionToken;
/** An academic session entity. */
export interface OneRosterV1p2AcademicSession extends OneRosterV1p2EntityBase {
  readonly title: string;
  readonly startDate: OneRosterV1p2Date;
  readonly endDate: OneRosterV1p2Date;
  readonly type: OneRosterV1p2AcademicSessionType;
  readonly schoolYear: string;
  readonly parent?: OneRosterV1p2AcademicSessionReference;
  readonly children?: ReadonlyArray<OneRosterV1p2AcademicSessionReference>;
}

/** Parse an academic session entity. */
export const parseOneRosterV1p2AcademicSession: RootParser<OneRosterV1p2AcademicSession> =
  entityParser(
    Schema.Struct({
      ...entityFields,
      title: Schema.NonEmptyString,
      startDate: calendarDate,
      endDate: calendarDate,
      type: extensibleToken("gradingPeriod", "semester", "schoolYear", "term"),
      schoolYear: Schema.NonEmptyString,
      parent: Schema.optionalKey(reference("academicSession")),
      children: Schema.optionalKey(Schema.Array(reference("academicSession"))),
    }),
  );

import * as Schema from "effect/Schema";
import type { RecordCodec } from "./one-roster-csv-record-row.js";
import {
  extensibleList,
  guidCell,
  textCell,
  vocabularyCell,
} from "./one-roster-csv-record-field-parsers.js";
import { defineRecord } from "./one-roster-csv-record-row.js";
import { resourceImportanceValues, resourceRoleValues } from "./one-roster-csv-resources-schema.js";
import type {
  OneRosterClassResourceRecord,
  OneRosterCourseResourceRecord,
  OneRosterResourceRecord,
  OneRosterUserResourceRecord,
} from "./one-roster-csv-resources-types.js";

/** Decode and encode resources.csv rows. */
export const resourceCodec: RecordCodec<OneRosterResourceRecord> = defineRecord(
  Schema.Struct({
    vendorResourceId: textCell.required,
    title: textCell.optional,
    roles: extensibleList(resourceRoleValues).optional,
    importance: vocabularyCell(resourceImportanceValues).optional,
    vendorId: textCell.optional,
    applicationId: textCell.optional,
  }),
);

/** Decode and encode classResources.csv rows. */
export const classResourceCodec: RecordCodec<OneRosterClassResourceRecord> = defineRecord(
  Schema.Struct({
    title: textCell.optional,
    classSourcedId: guidCell.required,
    resourceSourcedId: guidCell.required,
  }),
);

/** Decode and encode courseResources.csv rows. */
export const courseResourceCodec: RecordCodec<OneRosterCourseResourceRecord> = defineRecord(
  Schema.Struct({
    title: textCell.optional,
    courseSourcedId: guidCell.required,
    resourceSourcedId: guidCell.required,
  }),
);

/** Decode and encode userResources.csv rows. */
export const userResourceCodec: RecordCodec<OneRosterUserResourceRecord> = defineRecord(
  Schema.Struct({
    userSourcedId: guidCell.required,
    orgSourcedId: guidCell.optional,
    classSourcedId: guidCell.optional,
    resourceSourcedId: guidCell.required,
  }),
);

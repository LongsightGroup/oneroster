import type { Result } from "./result.js";
import type { RecordCodec } from "./one-roster-csv-record-row.js";
import { orderedCells } from "./one-roster-csv-record-cell-write.js";
import {
  categoryCodec,
  lineItemLearningObjectiveIdCodec,
  lineItemCodec,
  lineItemScoreScaleCodec,
  resultLearningObjectiveIdCodec,
  resultCodec,
  resultScoreScaleCodec,
  scoreScaleCodec,
} from "./one-roster-csv-gradebook-record-engine.js";
import type {
  OneRosterCategoryRecord,
  OneRosterLineItemLearningObjectiveIdRecord,
  OneRosterLineItemRecord,
  OneRosterLineItemScoreScaleRecord,
  OneRosterResultLearningObjectiveIdRecord,
  OneRosterResultRecord,
  OneRosterResultScoreScaleRecord,
  OneRosterScoreScaleRecord,
} from "./one-roster-csv-gradebook-types.js";
import {
  classResourceCodec,
  courseResourceCodec,
  resourceCodec,
  userResourceCodec,
} from "./one-roster-csv-resources-record-engine.js";
import type {
  OneRosterClassResourceRecord,
  OneRosterCourseResourceRecord,
  OneRosterResourceRecord,
  OneRosterUserResourceRecord,
} from "./one-roster-csv-resources-types.js";
import {
  academicSessionCodec,
  classCodec,
  courseCodec,
  demographicsCodec,
  enrollmentCodec,
  orgCodec,
  roleCodec,
  userProfileCodec,
  userCodec,
} from "./one-roster-csv-rostering-record-engine.js";
import type {
  OneRosterAcademicSessionRecord,
  OneRosterClassRecord,
  OneRosterCourseRecord,
  OneRosterDemographicsRecord,
  OneRosterEnrollmentRecord,
  OneRosterOrgRecord,
  OneRosterRoleRecord,
  OneRosterUserProfileRecord,
  OneRosterUserRecord,
} from "./one-roster-csv-rostering-types.js";
import { isOneRosterMetadataHeader } from "./one-roster-csv-metadata.js";
import { oneRosterCsvTableHeaders } from "./one-roster-csv-schema.js";

/** Typed OneRoster CSV record mapped by its canonical data file name. */
export type OneRosterCsvRecordByFileName = {
  readonly "academicSessions.csv": OneRosterAcademicSessionRecord;
  readonly "categories.csv": OneRosterCategoryRecord;
  readonly "classes.csv": OneRosterClassRecord;
  readonly "classResources.csv": OneRosterClassResourceRecord;
  readonly "courseResources.csv": OneRosterCourseResourceRecord;
  readonly "courses.csv": OneRosterCourseRecord;
  readonly "demographics.csv": OneRosterDemographicsRecord;
  readonly "enrollments.csv": OneRosterEnrollmentRecord;
  readonly "lineItemLearningObjectiveIds.csv": OneRosterLineItemLearningObjectiveIdRecord;
  readonly "lineItems.csv": OneRosterLineItemRecord;
  readonly "lineItemScoreScales.csv": OneRosterLineItemScoreScaleRecord;
  readonly "orgs.csv": OneRosterOrgRecord;
  readonly "resources.csv": OneRosterResourceRecord;
  readonly "resultLearningObjectiveIds.csv": OneRosterResultLearningObjectiveIdRecord;
  readonly "results.csv": OneRosterResultRecord;
  readonly "resultScoreScales.csv": OneRosterResultScoreScaleRecord;
  readonly "roles.csv": OneRosterRoleRecord;
  readonly "scoreScales.csv": OneRosterScoreScaleRecord;
  readonly "userProfiles.csv": OneRosterUserProfileRecord;
  readonly "userResources.csv": OneRosterUserResourceRecord;
  readonly "users.csv": OneRosterUserRecord;
};

/** Canonical data file names that have typed CSV record serializers. */
export type OneRosterCsvSerializableFileName = keyof OneRosterCsvRecordByFileName;

/** CSV-header-keyed object projection of one typed OneRoster CSV record. */
export type OneRosterCsvRecordObject = Readonly<Record<string, string>>;

type RecordCodecs = {
  readonly [K in OneRosterCsvSerializableFileName]: RecordCodec<OneRosterCsvRecordByFileName[K]>;
};

const codecs: RecordCodecs = {
  "academicSessions.csv": academicSessionCodec,
  "categories.csv": categoryCodec,
  "classes.csv": classCodec,
  "classResources.csv": classResourceCodec,
  "courseResources.csv": courseResourceCodec,
  "courses.csv": courseCodec,
  "demographics.csv": demographicsCodec,
  "enrollments.csv": enrollmentCodec,
  "lineItemLearningObjectiveIds.csv": lineItemLearningObjectiveIdCodec,
  "lineItems.csv": lineItemCodec,
  "lineItemScoreScales.csv": lineItemScoreScaleCodec,
  "orgs.csv": orgCodec,
  "resources.csv": resourceCodec,
  "resultLearningObjectiveIds.csv": resultLearningObjectiveIdCodec,
  "results.csv": resultCodec,
  "resultScoreScales.csv": resultScoreScaleCodec,
  "roles.csv": roleCodec,
  "scoreScales.csv": scoreScaleCodec,
  "userProfiles.csv": userProfileCodec,
  "userResources.csv": userResourceCodec,
  "users.csv": userCodec,
};

/** Select the typed row decoder paired with the file's serializer. */
export function recordDecoder<K extends OneRosterCsvSerializableFileName>(fileName: K) {
  return codecs[fileName].parse;
}

/** Select the checked encoder for the supplied table. */
export function recordEncoder<K extends OneRosterCsvSerializableFileName>(
  fileName: K,
): (
  record: OneRosterCsvRecordByFileName[K],
) => Result<OneRosterCsvRecordObject, string | undefined> {
  return codecs[fileName].encode;
}

/** Serialize one typed record into spec-defined CSV cells without metadata extension cells. Throws for invalid records. */
export function oneRosterRecordToCsvCells<TFileName extends OneRosterCsvSerializableFileName>(
  fileName: TFileName,
  record: OneRosterCsvRecordByFileName[TFileName],
): readonly string[] {
  const columns = codecs[fileName].encode(record);
  if (columns._tag === "err")
    throw new Error("OneRoster CSV record does not match its table schema.");
  return orderedCells(oneRosterCsvTableHeaders[fileName], columns.value);
}

/**
 * Project one typed record into canonical CSV header/value pairs, with sorted metadata fields.
 * Throws for invalid records or metadata keys outside the OneRoster `metadata.*` namespace.
 */
export function oneRosterRecordToCsvObject<TFileName extends OneRosterCsvSerializableFileName>(
  fileName: TFileName,
  record: OneRosterCsvRecordByFileName[TFileName],
): OneRosterCsvRecordObject {
  const headers = oneRosterCsvTableHeaders[fileName];
  const cells = oneRosterRecordToCsvCells(fileName, record);
  const output: Record<string, string> = {};

  for (let index = 0; index < headers.length; index += 1) {
    const header = headers[index];
    const cell = cells[index];

    if (header === undefined || cell === undefined) {
      throw new Error("OneRoster CSV record serializer/header invariant violated.");
    }

    output[header] = cell;
  }

  for (const header of Object.keys(record.metadata).toSorted()) {
    if (!isOneRosterMetadataHeader(header)) {
      throw new Error("OneRoster CSV metadata keys must be non-empty metadata.* headers.");
    }

    const value = record.metadata[header];

    if (value !== undefined) {
      output[header] = value;
    }
  }

  return output;
}

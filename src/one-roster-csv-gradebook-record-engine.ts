import * as Schema from "effect/Schema";
import type { RecordCodec } from "./one-roster-csv-record-row.js";
import {
  booleanCell,
  dateCell,
  extensibleCell,
  floatCell,
  guidCell,
  integerCell,
  stringList,
  textCell,
} from "./one-roster-csv-record-field-parsers.js";
import { defineRecord } from "./one-roster-csv-record-row.js";
import {
  learningObjectiveSourceValues,
  resultScoreStatusValues,
} from "./one-roster-csv-gradebook-schema.js";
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

/** Decode and encode categories.csv rows. */
export const categoryCodec: RecordCodec<OneRosterCategoryRecord> = defineRecord(
  Schema.Struct({ title: textCell.required, weight: integerCell.optional }),
);

/** Decode and encode lineItems.csv rows. */
export const lineItemCodec: RecordCodec<OneRosterLineItemRecord> = defineRecord(
  Schema.Struct({
    title: textCell.required,
    description: textCell.optional,
    assignDate: dateCell.required,
    dueDate: dateCell.required,
    classSourcedId: guidCell.required,
    categorySourcedId: guidCell.required,
    academicSessionSourcedId: guidCell.required,
    resultValueMin: floatCell.optional,
    resultValueMax: floatCell.optional,
    schoolSourcedId: guidCell.required,
  }),
);

/** Decode and encode results.csv rows. */
export const resultCodec: RecordCodec<OneRosterResultRecord> = defineRecord(
  Schema.Struct({
    lineItemSourcedId: guidCell.required,
    studentSourcedId: guidCell.required,
    scoreStatus: extensibleCell(resultScoreStatusValues).required,
    score: floatCell.optional,
    scoreDate: dateCell.required,
    comment: textCell.optional,
    textScore: textCell.optional,
    classSourcedId: guidCell.optional,
    inProgress: booleanCell.optional,
    incomplete: booleanCell.optional,
    late: booleanCell.optional,
    missing: booleanCell.optional,
  }),
);

/** Decode and encode scoreScales.csv rows. */
export const scoreScaleCodec: RecordCodec<OneRosterScoreScaleRecord> = defineRecord(
  Schema.Struct({
    title: textCell.required,
    type: textCell.required,
    orgSourcedId: guidCell.required,
    courseSourcedId: guidCell.required,
    classSourcedId: guidCell.required,
    scoreScaleValue: stringList.required,
  }),
);

/** Decode and encode lineItemLearningObjectiveIds.csv rows. */
export const lineItemLearningObjectiveIdCodec: RecordCodec<OneRosterLineItemLearningObjectiveIdRecord> =
  defineRecord(
    Schema.Struct({
      lineItemSourcedId: guidCell.required,
      source: extensibleCell(learningObjectiveSourceValues).required,
      learningObjectiveId: textCell.required,
    }),
  );

/** Decode and encode lineItemScoreScales.csv rows. */
export const lineItemScoreScaleCodec: RecordCodec<OneRosterLineItemScoreScaleRecord> = defineRecord(
  Schema.Struct({
    title: textCell.optional,
    lineItemSourcedId: guidCell.required,
    scoreScaleSourcedId: guidCell.required,
  }),
);

/** Decode and encode resultLearningObjectiveIds.csv rows. */
export const resultLearningObjectiveIdCodec: RecordCodec<OneRosterResultLearningObjectiveIdRecord> =
  defineRecord(
    Schema.Struct({
      resultSourcedId: guidCell.required,
      source: extensibleCell(learningObjectiveSourceValues).required,
      learningObjectiveId: textCell.required,
      score: floatCell.optional,
      textScore: textCell.optional,
    }),
  );

/** Decode and encode resultScoreScales.csv rows. */
export const resultScoreScaleCodec: RecordCodec<OneRosterResultScoreScaleRecord> = defineRecord(
  Schema.Struct({
    title: textCell.optional,
    resultSourcedId: guidCell.required,
    scoreScaleSourcedId: guidCell.required,
  }),
);

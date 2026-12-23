import { createProfileReferenceValidator } from "./one-roster-csv-profile-validation.js";
import type {
  OneRosterCsvGradebookPackage,
  OneRosterCsvGradebookRecordBase,
  OneRosterCsvGradebookReferenceIndexes,
} from "./one-roster-csv-gradebook-types.js";
import {
  buildGradebookReferenceIndexes,
  categoriesRecordSet,
  lineItemLearningObjectiveIdsRecordSet,
  lineItemsRecordSet,
  lineItemScoreScalesRecordSet,
  resultLearningObjectiveIdsRecordSet,
  resultsRecordSet,
  resultScoreScalesRecordSet,
  scoreScalesRecordSet,
  type GradebookRecordSet,
} from "./one-roster-csv-gradebook-tables.js";
import type { OneRosterCsvProfileReferenceValidationContextBase } from "./one-roster-csv-profile-reference-context.js";
import {
  defineOneRosterCsvReferenceRule,
  oneRosterCsvRecordSetTarget,
  optionalOneRosterCsvReference,
  type OneRosterCsvReferenceRule,
  type OneRosterCsvReferenceTarget,
} from "./one-roster-csv-record-reference-validation.js";
import { rosteringIndexTargets } from "./one-roster-csv-rostering-reference-targets.js";

type GradebookReferenceValidationContext = OneRosterCsvProfileReferenceValidationContextBase<
  OneRosterCsvGradebookPackage,
  OneRosterCsvGradebookReferenceIndexes
>;

type GradebookReferenceRule = OneRosterCsvReferenceRule<GradebookReferenceValidationContext>;

function gradebookRecordSetTarget<TRecord extends OneRosterCsvGradebookRecordBase>(
  recordSet: GradebookRecordSet<TRecord>,
): OneRosterCsvReferenceTarget<GradebookReferenceValidationContext> {
  return oneRosterCsvRecordSetTarget(recordSet, (context) => context.indexes);
}

const rosteringTargets = rosteringIndexTargets<GradebookReferenceValidationContext>();

/** Direct reference checks in canonical diagnostic order. */
export const GRADEBOOK_REFERENCE_RULES: readonly GradebookReferenceRule[] = [
  defineOneRosterCsvReferenceRule({
    source: lineItemsRecordSet,
    field: "classSourcedId",
    target: rosteringTargets.classes,
    getReferenceValues: (record) => [record.classSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: lineItemsRecordSet,
    field: "categorySourcedId",
    target: gradebookRecordSetTarget(categoriesRecordSet),
    getReferenceValues: (record) => [record.categorySourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: lineItemsRecordSet,
    field: "academicSessionSourcedId",
    target: rosteringTargets.academicSessions,
    getReferenceValues: (record) => [record.academicSessionSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: lineItemsRecordSet,
    field: "schoolSourcedId",
    target: rosteringTargets.orgs,
    getReferenceValues: (record) => [record.schoolSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: resultsRecordSet,
    field: "lineItemSourcedId",
    target: gradebookRecordSetTarget(lineItemsRecordSet),
    getReferenceValues: (record) => [record.lineItemSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: resultsRecordSet,
    field: "studentSourcedId",
    target: rosteringTargets.users,
    getReferenceValues: (record) => [record.studentSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: resultsRecordSet,
    field: "classSourcedId",
    target: rosteringTargets.classes,
    getReferenceValues: (record) => optionalOneRosterCsvReference(record.classSourcedId),
  }),
  defineOneRosterCsvReferenceRule({
    source: scoreScalesRecordSet,
    field: "orgSourcedId",
    target: rosteringTargets.orgs,
    getReferenceValues: (record) => [record.orgSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: scoreScalesRecordSet,
    field: "courseSourcedId",
    target: rosteringTargets.courses,
    getReferenceValues: (record) => [record.courseSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: scoreScalesRecordSet,
    field: "classSourcedId",
    target: rosteringTargets.classes,
    getReferenceValues: (record) => [record.classSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: lineItemLearningObjectiveIdsRecordSet,
    field: "lineItemSourcedId",
    target: gradebookRecordSetTarget(lineItemsRecordSet),
    getReferenceValues: (record) => [record.lineItemSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: lineItemScoreScalesRecordSet,
    field: "lineItemSourcedId",
    target: gradebookRecordSetTarget(lineItemsRecordSet),
    getReferenceValues: (record) => [record.lineItemSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: lineItemScoreScalesRecordSet,
    field: "scoreScaleSourcedId",
    target: gradebookRecordSetTarget(scoreScalesRecordSet),
    getReferenceValues: (record) => [record.scoreScaleSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: resultLearningObjectiveIdsRecordSet,
    field: "resultSourcedId",
    target: gradebookRecordSetTarget(resultsRecordSet),
    getReferenceValues: (record) => [record.resultSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: resultScoreScalesRecordSet,
    field: "resultSourcedId",
    target: gradebookRecordSetTarget(resultsRecordSet),
    getReferenceValues: (record) => [record.resultSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: resultScoreScalesRecordSet,
    field: "scoreScaleSourcedId",
    target: gradebookRecordSetTarget(scoreScalesRecordSet),
    getReferenceValues: (record) => [record.scoreScaleSourcedId],
  }),
];

/** Build indexes and collect all gradebook reference failures. */
export const collectOneRosterCsvGradebookValidation = createProfileReferenceValidator<
  OneRosterCsvGradebookPackage,
  OneRosterCsvGradebookReferenceIndexes
>({
  buildIndexes: buildGradebookReferenceIndexes,
  rules: GRADEBOOK_REFERENCE_RULES,
});

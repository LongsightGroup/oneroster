import { createProfileReferenceValidator } from "./one-roster-csv-profile-validation.js";
import {
  buildResourcesReferenceIndexes,
  classResourcesRecordSet,
  courseResourcesRecordSet,
  resourcesRecordSet,
  userResourcesRecordSet,
  type ResourcesRecordSet,
} from "./one-roster-csv-resources-tables.js";
import type {
  OneRosterCsvResourcesPackage,
  OneRosterCsvResourcesRecordBase,
  OneRosterCsvResourcesReferenceIndexes,
} from "./one-roster-csv-resources-types.js";
import type { OneRosterCsvProfileReferenceValidationContextBase } from "./one-roster-csv-profile-reference-context.js";
import {
  defineOneRosterCsvReferenceRule,
  oneRosterCsvRecordSetTarget,
  optionalOneRosterCsvReference,
  type OneRosterCsvReferenceRule,
  type OneRosterCsvReferenceTarget,
} from "./one-roster-csv-record-reference-validation.js";
import { rosteringIndexTargets } from "./one-roster-csv-rostering-reference-targets.js";

type ResourcesReferenceValidationContext = OneRosterCsvProfileReferenceValidationContextBase<
  OneRosterCsvResourcesPackage,
  OneRosterCsvResourcesReferenceIndexes
>;

type ResourcesReferenceRule = OneRosterCsvReferenceRule<ResourcesReferenceValidationContext>;

function resourcesRecordSetTarget<TRecord extends OneRosterCsvResourcesRecordBase>(
  recordSet: ResourcesRecordSet<TRecord>,
): OneRosterCsvReferenceTarget<ResourcesReferenceValidationContext> {
  return oneRosterCsvRecordSetTarget(recordSet, (context) => context.indexes);
}

const rosteringTargets = rosteringIndexTargets<ResourcesReferenceValidationContext>();

/** Direct reference checks in canonical diagnostic order. */
export const RESOURCES_REFERENCE_RULES: readonly ResourcesReferenceRule[] = [
  defineOneRosterCsvReferenceRule({
    source: classResourcesRecordSet,
    field: "classSourcedId",
    target: rosteringTargets.classes,
    getReferenceValues: (record) => [record.classSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: classResourcesRecordSet,
    field: "resourceSourcedId",
    target: resourcesRecordSetTarget(resourcesRecordSet),
    getReferenceValues: (record) => [record.resourceSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: courseResourcesRecordSet,
    field: "courseSourcedId",
    target: rosteringTargets.courses,
    getReferenceValues: (record) => [record.courseSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: courseResourcesRecordSet,
    field: "resourceSourcedId",
    target: resourcesRecordSetTarget(resourcesRecordSet),
    getReferenceValues: (record) => [record.resourceSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: userResourcesRecordSet,
    field: "userSourcedId",
    target: rosteringTargets.users,
    getReferenceValues: (record) => [record.userSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: userResourcesRecordSet,
    field: "orgSourcedId",
    target: rosteringTargets.orgs,
    getReferenceValues: (record) => optionalOneRosterCsvReference(record.orgSourcedId),
  }),
  defineOneRosterCsvReferenceRule({
    source: userResourcesRecordSet,
    field: "classSourcedId",
    target: rosteringTargets.classes,
    getReferenceValues: (record) => optionalOneRosterCsvReference(record.classSourcedId),
  }),
  defineOneRosterCsvReferenceRule({
    source: userResourcesRecordSet,
    field: "resourceSourcedId",
    target: resourcesRecordSetTarget(resourcesRecordSet),
    getReferenceValues: (record) => [record.resourceSourcedId],
  }),
];

/** Build indexes and collect all resources reference failures. */
export const collectOneRosterCsvResourcesValidation = createProfileReferenceValidator<
  OneRosterCsvResourcesPackage,
  OneRosterCsvResourcesReferenceIndexes
>({
  buildIndexes: buildResourcesReferenceIndexes,
  rules: RESOURCES_REFERENCE_RULES,
});

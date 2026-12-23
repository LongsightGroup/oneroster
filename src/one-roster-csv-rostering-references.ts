import * as Effect from "effect/Effect";
import type { OneRosterCsvRosteringValidationState } from "./one-roster-csv-rostering-validation.js";
import { createProfileManifestPresenceChecker } from "./one-roster-csv-profile-reference-context.js";
import {
  defineOneRosterCsvReferenceRule,
  oneRosterCsvRecordSetTarget,
  optionalOneRosterCsvReference,
  validateOneRosterCsvReferences,
  type OneRosterCsvReferenceRule,
  type OneRosterCsvReferenceTarget,
  type OneRosterCsvReferenceValidationContext,
  type OneRosterCsvReferenceValidationOptions,
} from "./one-roster-csv-record-reference-validation.js";
import {
  academicSessionsRecordSet,
  buildRosteringReferenceIndexes,
  classesRecordSet,
  coursesRecordSet,
  demographicsRecordSet,
  enrollmentsRecordSet,
  orgsRecordSet,
  rolesRecordSet,
  type RosteringRecordSet,
  userProfilesRecordSet,
  usersRecordSet,
} from "./one-roster-csv-rostering-tables.js";
import type {
  OneRosterCsvRosteringPackage,
  OneRosterCsvRosteringRecordBase,
  OneRosterCsvRosteringReferenceIndexes,
} from "./one-roster-csv-rostering-types.js";
type ReferenceValidationContext =
  OneRosterCsvReferenceValidationContext<OneRosterCsvRosteringPackage> & {
    readonly indexes: OneRosterCsvRosteringReferenceIndexes;
  };

type ReferenceRule = OneRosterCsvReferenceRule<ReferenceValidationContext>;

function rosteringRecordSetTarget<TRecord extends OneRosterCsvRosteringRecordBase>(
  recordSet: RosteringRecordSet<TRecord>,
): OneRosterCsvReferenceTarget<ReferenceValidationContext> {
  return oneRosterCsvRecordSetTarget(recordSet, (context) => context.indexes);
}

/** Direct reference checks in canonical diagnostic order. */
export const ROSTERING_REFERENCE_RULES: readonly ReferenceRule[] = [
  defineOneRosterCsvReferenceRule({
    source: academicSessionsRecordSet,
    field: "parentSourcedId",
    target: rosteringRecordSetTarget(academicSessionsRecordSet),
    getReferenceValues: (record) => optionalOneRosterCsvReference(record.parentSourcedId),
  }),
  defineOneRosterCsvReferenceRule({
    source: orgsRecordSet,
    field: "parentSourcedId",
    target: rosteringRecordSetTarget(orgsRecordSet),
    getReferenceValues: (record) => optionalOneRosterCsvReference(record.parentSourcedId),
  }),
  defineOneRosterCsvReferenceRule({
    source: coursesRecordSet,
    field: "schoolYearSourcedId",
    target: rosteringRecordSetTarget(academicSessionsRecordSet),
    getReferenceValues: (record) => optionalOneRosterCsvReference(record.schoolYearSourcedId),
  }),
  defineOneRosterCsvReferenceRule({
    source: coursesRecordSet,
    field: "orgSourcedId",
    target: rosteringRecordSetTarget(orgsRecordSet),
    getReferenceValues: (record) => [record.orgSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: classesRecordSet,
    field: "courseSourcedId",
    target: rosteringRecordSetTarget(coursesRecordSet),
    getReferenceValues: (record) => [record.courseSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: classesRecordSet,
    field: "schoolSourcedId",
    target: rosteringRecordSetTarget(orgsRecordSet),
    getReferenceValues: (record) => [record.schoolSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: classesRecordSet,
    field: "termSourcedIds",
    target: rosteringRecordSetTarget(academicSessionsRecordSet),
    getReferenceValues: (record) => record.termSourcedIds,
  }),
  defineOneRosterCsvReferenceRule({
    source: usersRecordSet,
    field: "agentSourcedIds",
    target: rosteringRecordSetTarget(usersRecordSet),
    getReferenceValues: (record) => record.agentSourcedIds,
  }),
  defineOneRosterCsvReferenceRule({
    source: usersRecordSet,
    field: "primaryOrgSourcedId",
    target: rosteringRecordSetTarget(orgsRecordSet),
    getReferenceValues: (record) => optionalOneRosterCsvReference(record.primaryOrgSourcedId),
  }),
  defineOneRosterCsvReferenceRule({
    source: rolesRecordSet,
    field: "userSourcedId",
    target: rosteringRecordSetTarget(usersRecordSet),
    getReferenceValues: (record) => [record.userSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: rolesRecordSet,
    field: "orgSourcedId",
    target: rosteringRecordSetTarget(orgsRecordSet),
    getReferenceValues: (record) => [record.orgSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: rolesRecordSet,
    field: "userProfileSourcedId",
    target: rosteringRecordSetTarget(userProfilesRecordSet),
    getReferenceValues: (record) => optionalOneRosterCsvReference(record.userProfileSourcedId),
  }),
  defineOneRosterCsvReferenceRule({
    source: enrollmentsRecordSet,
    field: "classSourcedId",
    target: rosteringRecordSetTarget(classesRecordSet),
    getReferenceValues: (record) => [record.classSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: enrollmentsRecordSet,
    field: "schoolSourcedId",
    target: rosteringRecordSetTarget(orgsRecordSet),
    getReferenceValues: (record) => [record.schoolSourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: enrollmentsRecordSet,
    field: "userSourcedId",
    target: rosteringRecordSetTarget(usersRecordSet),
    getReferenceValues: (record) => [record.userSourcedId],
  }),
  // demographics.csv sourcedId must match a users.csv sourcedId (1:1 extension of user identity).
  defineOneRosterCsvReferenceRule({
    source: demographicsRecordSet,
    field: "sourcedId",
    target: rosteringRecordSetTarget(usersRecordSet),
    getReferenceValues: (record) => [record.sourcedId],
  }),
  defineOneRosterCsvReferenceRule({
    source: userProfilesRecordSet,
    field: "userSourcedId",
    target: rosteringRecordSetTarget(usersRecordSet),
    getReferenceValues: (record) => [record.userSourcedId],
  }),
];

/** Collect duplicate and reference validation diagnostics for typed rostering records. */
export function collectOneRosterCsvRosteringValidation(
  packageValue: OneRosterCsvRosteringPackage,
  options: OneRosterCsvReferenceValidationOptions = {},
): Effect.Effect<OneRosterCsvRosteringValidationState> {
  return Effect.gen(function* () {
    const { indexes, diagnostics } = yield* buildRosteringReferenceIndexes(packageValue);
    const references = yield* validateOneRosterCsvReferences(ROSTERING_REFERENCE_RULES, {
      packageValue,
      indexes,
      referenceMode: options.referenceMode ?? "bulkOnly",
      isTargetFilePresent: createProfileManifestPresenceChecker(packageValue),
    });
    return { indexes, diagnostics: [...diagnostics, ...references] };
  });
}

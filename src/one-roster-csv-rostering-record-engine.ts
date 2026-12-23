import * as Schema from "effect/Schema";
import type { RecordCodec } from "./one-roster-csv-record-row.js";
import {
  booleanCell,
  dateCell,
  extensibleCell,
  guidCell,
  guidList,
  stringList,
  textCell,
  userIdsCell,
  vocabularyCell,
  yearCell,
} from "./one-roster-csv-record-field-parsers.js";
import { defineRecord, defineSubjectRecord, subjectLists } from "./one-roster-csv-record-row.js";
import {
  academicSessionTypeValues,
  classTypeValues,
  demographicsSexValues,
  enrollmentRoleValues,
  orgTypeValues,
  roleTypeValues,
  roleValues,
} from "./one-roster-csv-rostering-schema.js";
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

/** Decode and encode academicSessions.csv rows. */
export const academicSessionCodec: RecordCodec<OneRosterAcademicSessionRecord> = defineRecord(
  Schema.Struct({
    title: textCell.required,
    type: extensibleCell(academicSessionTypeValues).required,
    startDate: dateCell.required,
    endDate: dateCell.required,
    parentSourcedId: guidCell.optional,
    schoolYear: yearCell.required,
  }),
);

/** Decode and encode orgs.csv rows. */
export const orgCodec: RecordCodec<OneRosterOrgRecord> = defineRecord(
  Schema.Struct({
    name: textCell.required,
    type: extensibleCell(orgTypeValues).required,
    identifier: textCell.optional,
    parentSourcedId: guidCell.optional,
  }),
);

/** Decode and encode courses.csv rows. */
export const courseCodec: RecordCodec<OneRosterCourseRecord> = defineSubjectRecord(
  Schema.Struct({
    schoolYearSourcedId: guidCell.optional,
    title: textCell.required,
    courseCode: textCell.optional,
    grades: stringList.optional,
    orgSourcedId: guidCell.required,
    subjectLists,
  }),
  ({ subjectLists: pair, ...fields }) => ({ ...fields, ...pair }),
);

/** Decode and encode classes.csv rows. */
export const classCodec: RecordCodec<OneRosterClassRecord> = defineSubjectRecord(
  Schema.Struct({
    title: textCell.required,
    grades: stringList.optional,
    courseSourcedId: guidCell.required,
    classCode: textCell.optional,
    classType: extensibleCell(classTypeValues).required,
    location: textCell.optional,
    schoolSourcedId: guidCell.required,
    termSourcedIds: guidList.required,
    subjectLists,
    periods: stringList.optional,
  }),
  ({ subjectLists: pair, periods, ...fields }) => ({ ...fields, ...pair, periods }),
);

/** Decode and encode users.csv rows. */
export const userCodec: RecordCodec<OneRosterUserRecord> = defineRecord(
  Schema.Struct({
    enabledUser: booleanCell.required,
    username: textCell.required,
    userIds: userIdsCell,
    givenName: textCell.required,
    familyName: textCell.required,
    middleName: textCell.optional,
    identifier: textCell.optional,
    email: textCell.optional,
    sms: textCell.optional,
    phone: textCell.optional,
    agentSourcedIds: guidList.optional,
    grades: stringList.optional,
    password: textCell.optional,
    userMasterIdentifier: textCell.optional,
    preferredGivenName: textCell.optional,
    preferredMiddleName: textCell.optional,
    preferredFamilyName: textCell.optional,
    primaryOrgSourcedId: guidCell.optional,
    pronouns: textCell.optional,
  }),
);

/** Decode and encode roles.csv rows. */
export const roleCodec: RecordCodec<OneRosterRoleRecord> = defineRecord(
  Schema.Struct({
    userSourcedId: guidCell.required,
    roleType: vocabularyCell(roleTypeValues).required,
    role: extensibleCell(roleValues).required,
    beginDate: dateCell.optional,
    endDate: dateCell.optional,
    orgSourcedId: guidCell.required,
    userProfileSourcedId: guidCell.optional,
  }),
);

/** Decode and encode enrollments.csv rows. */
export const enrollmentCodec: RecordCodec<OneRosterEnrollmentRecord> = defineRecord(
  Schema.Struct({
    classSourcedId: guidCell.required,
    schoolSourcedId: guidCell.required,
    userSourcedId: guidCell.required,
    role: extensibleCell(enrollmentRoleValues).required,
    primary: booleanCell.optional,
    beginDate: dateCell.optional,
    endDate: dateCell.optional,
  }),
);

/** Decode and encode demographics.csv rows. */
export const demographicsCodec: RecordCodec<OneRosterDemographicsRecord> = defineRecord(
  Schema.Struct({
    birthDate: dateCell.optional,
    sex: extensibleCell(demographicsSexValues).optional,
    americanIndianOrAlaskaNative: booleanCell.optional,
    asian: booleanCell.optional,
    blackOrAfricanAmerican: booleanCell.optional,
    nativeHawaiianOrOtherPacificIslander: booleanCell.optional,
    white: booleanCell.optional,
    demographicRaceTwoOrMoreRaces: booleanCell.optional,
    hispanicOrLatinoEthnicity: booleanCell.optional,
    countryOfBirthCode: textCell.optional,
    stateOfBirthAbbreviation: textCell.optional,
    cityOfBirth: textCell.optional,
    publicSchoolResidenceStatus: textCell.optional,
  }),
);

/** Decode and encode userProfiles.csv rows. */
export const userProfileCodec: RecordCodec<OneRosterUserProfileRecord> = defineRecord(
  Schema.Struct({
    userSourcedId: guidCell.required,
    profileType: textCell.required,
    vendorId: textCell.required,
    applicationId: textCell.optional,
    description: textCell.optional,
    credentialType: textCell.required,
    username: textCell.required,
    password: textCell.optional,
  }),
);

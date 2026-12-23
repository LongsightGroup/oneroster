import { csvVocabulary } from "./one-roster-csv-vocabulary.js";
import type { OneRosterCsvRosteringFileName } from "./one-roster-csv-rostering-types.js";
export {
  formatVocabularyExpected,
  type OneRosterCsvFieldRequiredness as FieldRequiredness,
} from "./one-roster-csv-record-schema.js";

/** Spec-defined headers for academicSessions.csv in exact order. */
export const academicSessionHeaders = [
  "sourcedId",
  "status",
  "dateLastModified",
  "title",
  "type",
  "startDate",
  "endDate",
  "parentSourcedId",
  "schoolYear",
] as const;

/** Spec-defined headers for orgs.csv in exact order. */
export const orgHeaders = [
  "sourcedId",
  "status",
  "dateLastModified",
  "name",
  "type",
  "identifier",
  "parentSourcedId",
] as const;

/** Spec-defined headers for courses.csv in exact order. */
export const courseHeaders = [
  "sourcedId",
  "status",
  "dateLastModified",
  "schoolYearSourcedId",
  "title",
  "courseCode",
  "grades",
  "orgSourcedId",
  "subjects",
  "subjectCodes",
] as const;

/** Spec-defined headers for classes.csv in exact order. */
export const classHeaders = [
  "sourcedId",
  "status",
  "dateLastModified",
  "title",
  "grades",
  "courseSourcedId",
  "classCode",
  "classType",
  "location",
  "schoolSourcedId",
  "termSourcedIds",
  "subjects",
  "subjectCodes",
  "periods",
] as const;

/** Spec-defined headers for users.csv in exact order. */
export const userHeaders = [
  "sourcedId",
  "status",
  "dateLastModified",
  "enabledUser",
  "username",
  "userIds",
  "givenName",
  "familyName",
  "middleName",
  "identifier",
  "email",
  "sms",
  "phone",
  "agentSourcedIds",
  "grades",
  "password",
  "userMasterIdentifier",
  "preferredGivenName",
  "preferredMiddleName",
  "preferredFamilyName",
  "primaryOrgSourcedId",
  "pronouns",
] as const;

/** Spec-defined headers for roles.csv in exact order. */
export const roleHeaders = [
  "sourcedId",
  "status",
  "dateLastModified",
  "userSourcedId",
  "roleType",
  "role",
  "beginDate",
  "endDate",
  "orgSourcedId",
  "userProfileSourcedId",
] as const;

/** Spec-defined headers for enrollments.csv in exact order. */
export const enrollmentHeaders = [
  "sourcedId",
  "status",
  "dateLastModified",
  "classSourcedId",
  "schoolSourcedId",
  "userSourcedId",
  "role",
  "primary",
  "beginDate",
  "endDate",
] as const;

/** Spec-defined headers for demographics.csv in exact order. */
export const demographicsHeaders = [
  "sourcedId",
  "status",
  "dateLastModified",
  "birthDate",
  "sex",
  "americanIndianOrAlaskaNative",
  "asian",
  "blackOrAfricanAmerican",
  "nativeHawaiianOrOtherPacificIslander",
  "white",
  "demographicRaceTwoOrMoreRaces",
  "hispanicOrLatinoEthnicity",
  "countryOfBirthCode",
  "stateOfBirthAbbreviation",
  "cityOfBirth",
  "publicSchoolResidenceStatus",
] as const;

/** Spec-defined headers for userProfiles.csv in exact order. */
export const userProfileHeaders = [
  "sourcedId",
  "status",
  "dateLastModified",
  "userSourcedId",
  "profileType",
  "vendorId",
  "applicationId",
  "description",
  "credentialType",
  "username",
  "password",
] as const;

/** All rostering table headers keyed by file name for tests and tooling. */
export const rosteringTableHeaders: Readonly<
  Record<OneRosterCsvRosteringFileName, readonly string[]>
> = {
  "academicSessions.csv": academicSessionHeaders,
  "orgs.csv": orgHeaders,
  "courses.csv": courseHeaders,
  "classes.csv": classHeaders,
  "users.csv": userHeaders,
  "roles.csv": roleHeaders,
  "enrollments.csv": enrollmentHeaders,
  "demographics.csv": demographicsHeaders,
  "userProfiles.csv": userProfileHeaders,
};

export const academicSessionTypeValues = csvVocabulary([
  "gradingPeriod",
  "semester",
  "schoolYear",
  "term",
]);
export const orgTypeValues = csvVocabulary([
  "department",
  "school",
  "district",
  "local",
  "state",
  "national",
]);
export const classTypeValues = csvVocabulary(["homeroom", "scheduled"]);
export const roleTypeValues = csvVocabulary(["primary", "secondary"]);
export const roleValues = csvVocabulary([
  "aide",
  "counselor",
  "districtAdministrator",
  "guardian",
  "parent",
  "principal",
  "proctor",
  "relative",
  "siteAdministrator",
  "student",
  "systemAdministrator",
  "teacher",
]);
export const enrollmentRoleValues = csvVocabulary([
  "administrator",
  "proctor",
  "student",
  "teacher",
]);
export const demographicsSexValues = csvVocabulary(["male", "female", "unspecified", "other"]);

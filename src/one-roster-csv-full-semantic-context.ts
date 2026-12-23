import type { OneRosterCsvDataFileName } from "./one-roster-csv-file.js";
import {
  classUserKey,
  type OneRosterEnrollmentRelationshipIndexes,
} from "./one-roster-csv-enrollment-indexes.js";
import type { OneRosterCsvFullPackage } from "./one-roster-csv-full.js";
import type { OneRosterCsvGradebookReferenceIndexes } from "./one-roster-csv-gradebook-types.js";
import { isManifestDataFilePresent } from "./one-roster-csv-manifest.js";
import { appendIndexedMapValue } from "./one-roster-csv-indexed-map.js";
import type { OneRosterGuid } from "./one-roster-csv-primitive.js";
import type { OneRosterCsvReferenceValidationMode } from "./one-roster-csv-record-reference-validation.js";
import type { OneRosterCsvResourcesReferenceIndexes } from "./one-roster-csv-resources-types.js";
import type {
  OneRosterCsvRosteringReferenceIndexes,
  OneRosterEnrollmentRecord,
  OneRosterRoleRecord,
} from "./one-roster-csv-rostering-types.js";

export { classUserKey } from "./one-roster-csv-enrollment-indexes.js";

/** Internal lookup indexes used only by full-package semantic validation. */
export type OneRosterCsvFullSemanticIndexes = {
  readonly enrollmentsByClassAndUser: ReadonlyMap<string, readonly OneRosterEnrollmentRecord[]>;
  readonly enrollmentsByUserSourcedId: ReadonlyMap<
    OneRosterGuid,
    readonly OneRosterEnrollmentRecord[]
  >;
  readonly rolesByUser: ReadonlyMap<OneRosterGuid, readonly OneRosterRoleRecord[]>;
  readonly rolesByUserOrg: ReadonlyMap<string, readonly OneRosterRoleRecord[]>;
};

/** Shared context for full-package semantic validation modules. */
export type OneRosterCsvFullSemanticContext = {
  readonly packageValue: OneRosterCsvFullPackage;
  readonly rosteringIndexes: OneRosterCsvRosteringReferenceIndexes;
  readonly gradebookIndexes: OneRosterCsvGradebookReferenceIndexes;
  readonly resourcesIndexes: OneRosterCsvResourcesReferenceIndexes;
  readonly semanticIndexes: OneRosterCsvFullSemanticIndexes;
  readonly referenceMode: OneRosterCsvReferenceValidationMode;
  readonly isManifestFilePresent: (fileName: OneRosterCsvDataFileName) => boolean;
  readonly hasClassEnrollment: (
    classSourcedId: OneRosterGuid,
    userSourcedId: OneRosterGuid,
  ) => boolean;
};

/** Build private role indexes for cross-record semantic checks. */
export function buildRoleIndexes(roles: readonly OneRosterRoleRecord[]) {
  const builder = createRoleIndexes();
  for (const role of roles) builder.add(role);
  return builder.indexes;
}

/** Update the two role lookups from one decoded record. */
export function createRoleIndexes() {
  const rolesByUser = new Map<OneRosterGuid, OneRosterRoleRecord[]>();
  const rolesByUserOrg = new Map<string, OneRosterRoleRecord[]>();

  function add(role: OneRosterRoleRecord) {
    appendIndexedMapValue(rolesByUser, role.userSourcedId, role);
    appendIndexedMapValue(rolesByUserOrg, userOrgKey(role.userSourcedId, role.orgSourcedId), role);
  }

  return { add, indexes: { rolesByUser, rolesByUserOrg } };
}

/** Typed package and reference indexes shared by all semantic checks. */
export type OneRosterCsvFullSemanticValidationInput = {
  readonly packageValue: OneRosterCsvFullPackage;
  readonly rosteringIndexes: OneRosterCsvRosteringReferenceIndexes;
  readonly gradebookIndexes: OneRosterCsvGradebookReferenceIndexes;
  readonly resourcesIndexes: OneRosterCsvResourcesReferenceIndexes;
  readonly enrollmentIndexes: OneRosterEnrollmentRelationshipIndexes;
  readonly referenceMode: OneRosterCsvReferenceValidationMode;
};

/** Build role indexes once for the full set of rules. */
export function buildOneRosterCsvFullSemanticContext(
  input: OneRosterCsvFullSemanticValidationInput,
  roles = buildRoleIndexes(input.packageValue.rosteringPackage.roles),
): OneRosterCsvFullSemanticContext {
  const semanticIndexes = {
    ...roles,
    enrollmentsByClassAndUser: input.enrollmentIndexes.enrollmentsByClassAndUser,
    enrollmentsByUserSourcedId: input.enrollmentIndexes.enrollmentsByUserSourcedId,
  };
  const fileModes = input.packageValue.rosteringPackage.manifest.fileModes;

  return {
    packageValue: input.packageValue,
    rosteringIndexes: input.rosteringIndexes,
    gradebookIndexes: input.gradebookIndexes,
    resourcesIndexes: input.resourcesIndexes,
    semanticIndexes,
    referenceMode: input.referenceMode,
    isManifestFilePresent: (fileName) => isManifestDataFilePresent(fileModes, fileName),
    hasClassEnrollment: (classSourcedId, userSourcedId) =>
      semanticIndexes.enrollmentsByClassAndUser.has(classUserKey(classSourcedId, userSourcedId)),
  };
}

/** Build a stable private key for user/org role lookups. */
export function userOrgKey(userSourcedId: OneRosterGuid, orgSourcedId: OneRosterGuid): string {
  return `${userSourcedId}|${orgSourcedId}`;
}

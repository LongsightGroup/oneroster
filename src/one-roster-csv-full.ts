import type { ZipSource } from "./zip-stream.js";
import { readZipStream } from "./one-roster-csv-package-stream.js";
import { runPromiseResult, runSyncResult } from "./effect-result.js";
import { readPackageZip, readProfile } from "./one-roster-csv-read.js";
import { parseOneRosterCsvLayeredPackage } from "./one-roster-csv-layered-package.js";
import { parseGradebookPackageRecords } from "./one-roster-csv-gradebook-tables.js";
import type { OneRosterCsvGradebookPackage } from "./one-roster-csv-gradebook-types.js";
import type { OneRosterCsvPackage, OneRosterCsvPackageOptions } from "./one-roster-csv-package.js";
import type { OneRosterCsvPackageDiagnostic } from "./one-roster-csv-package-diagnostic.js";
import { parseResourcesPackageRecords } from "./one-roster-csv-resources-tables.js";
import type { OneRosterCsvResourcesPackage } from "./one-roster-csv-resources-types.js";
import type { OneRosterCsvRosteringPackage } from "./one-roster-csv-rostering-types.js";
import type { Result } from "./result.js";

export type {
  OneRosterCategoryRecord,
  OneRosterCsvGradebookFileName,
  OneRosterCsvGradebookRecordBase,
  OneRosterLearningObjectiveSource,
  OneRosterLineItemLearningObjectiveIdRecord,
  OneRosterLineItemRecord,
  OneRosterLineItemScoreScaleRecord,
  OneRosterResultLearningObjectiveIdRecord,
  OneRosterResultRecord,
  OneRosterResultScoreScaleRecord,
  OneRosterResultScoreStatus,
  OneRosterScoreScaleRecord,
} from "./one-roster-csv-gradebook-types.js";
export type {
  OneRosterClassResourceRecord,
  OneRosterCourseResourceRecord,
  OneRosterCsvResourcesFileName,
  OneRosterCsvResourcesRecordBase,
  OneRosterResourceImportance,
  OneRosterResourceRecord,
  OneRosterResourceRole,
  OneRosterUserResourceRecord,
} from "./one-roster-csv-resources-types.js";
export type {
  OneRosterAcademicSessionRecord,
  OneRosterClassRecord,
  OneRosterCourseRecord,
  OneRosterCsvRosteringFileName,
  OneRosterCsvRosteringRecordBase,
  OneRosterDemographicsRecord,
  OneRosterEnrollmentRecord,
  OneRosterOrgRecord,
  OneRosterRoleRecord,
  OneRosterUserProfileRecord,
  OneRosterUserRecord,
} from "./one-roster-csv-rostering-types.js";

/** Typed OneRoster CSV package containing all supported CSV binding record layers. */
export type OneRosterCsvFullPackage = {
  readonly rosteringPackage: OneRosterCsvRosteringPackage;
  readonly gradebookPackage: OneRosterCsvGradebookPackage;
  readonly resourcesPackage: OneRosterCsvResourcesPackage;
};

function parseFullProfileRecords(
  packageValue: OneRosterCsvPackage,
  rosteringPackage: OneRosterCsvRosteringPackage | undefined,
  diagnostics: OneRosterCsvPackageDiagnostic[],
):
  | {
      readonly gradebookPackage: OneRosterCsvGradebookPackage;
      readonly resourcesPackage: OneRosterCsvResourcesPackage;
    }
  | undefined {
  const gradebookRecords = parseGradebookPackageRecords(packageValue, diagnostics);
  const resourcesRecords = parseResourcesPackageRecords(packageValue, diagnostics);
  if (rosteringPackage === undefined) return undefined;

  return {
    gradebookPackage: {
      rosteringPackage,
      ...gradebookRecords,
    },
    resourcesPackage: {
      rosteringPackage,
      ...resourcesRecords,
    },
  };
}

/** Parse a streamed OneRoster CSV ZIP archive into all supported typed CSV record layers. */
export function parseOneRosterCsvFullZipStream(
  source: ZipSource,
  options: OneRosterCsvPackageOptions = {},
): Promise<Result<OneRosterCsvFullPackage, readonly OneRosterCsvPackageDiagnostic[]>> {
  return runPromiseResult(
    readProfile(readZipStream(source, options), parseOneRosterCsvFullPackage),
  );
}

/** Parse a OneRoster CSV ZIP archive into all supported typed CSV record layers. */
export function parseOneRosterCsvFullZip(
  bytes: Uint8Array,
  options: OneRosterCsvPackageOptions = {},
): Result<OneRosterCsvFullPackage, readonly OneRosterCsvPackageDiagnostic[]> {
  return runSyncResult(readProfile(readPackageZip(bytes, options), parseOneRosterCsvFullPackage));
}

/** Parse an already-normalized OneRoster CSV package into all supported typed CSV record layers. */
export function parseOneRosterCsvFullPackage(
  packageValue: OneRosterCsvPackage,
): Result<OneRosterCsvFullPackage, readonly OneRosterCsvPackageDiagnostic[]> {
  return parseOneRosterCsvLayeredPackage(packageValue, parseFullProfileRecords);
}

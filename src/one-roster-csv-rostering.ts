import { runSyncResult } from "./effect-result.js";
import { readPackageZip, readProfile } from "./one-roster-csv-read.js";
import type { OneRosterCsvPackage, OneRosterCsvPackageOptions } from "./one-roster-csv-package.js";
import type { OneRosterCsvPackageDiagnostic } from "./one-roster-csv-package-diagnostic.js";
import { assembleOneRosterCsvRosteringPackage } from "./one-roster-csv-rostering-tables.js";
import type { OneRosterCsvRosteringPackage } from "./one-roster-csv-rostering-types.js";
import { err, ok, type Result } from "./result.js";

export type {
  OneRosterAcademicSessionRecord,
  OneRosterAcademicSessionType,
  OneRosterClassRecord,
  OneRosterClassType,
  OneRosterCourseRecord,
  OneRosterCsvBulkLifecycle,
  OneRosterCsvDeltaLifecycle,
  OneRosterCsvDeltaStatus,
  OneRosterCsvRecordMetadata,
  OneRosterCsvRosteringFileName,
  OneRosterCsvRosteringPackage,
  OneRosterCsvRosteringRecordBase,
  OneRosterCsvRowLifecycle,
  OneRosterDemographicsRecord,
  OneRosterDemographicsSex,
  OneRosterEnrollmentRecord,
  OneRosterEnrollmentRole,
  OneRosterExtensionVocabularyToken,
  OneRosterOrgRecord,
  OneRosterOrgType,
  OneRosterRole,
  OneRosterRoleRecord,
  OneRosterRoleType,
  OneRosterUserProfileRecord,
  OneRosterUserRecord,
} from "./one-roster-csv-rostering-types.js";

/** Parse a OneRoster CSV ZIP archive into typed core rostering records. */
export function parseOneRosterCsvRosteringZip(
  bytes: Uint8Array,
  options: OneRosterCsvPackageOptions = {},
): Result<OneRosterCsvRosteringPackage, readonly OneRosterCsvPackageDiagnostic[]> {
  return runSyncResult(
    readProfile(readPackageZip(bytes, options), parseOneRosterCsvRosteringPackage),
  );
}

/** Parse an already-normalized OneRoster CSV package into typed core rostering records. */
export function parseOneRosterCsvRosteringPackage(
  packageValue: OneRosterCsvPackage,
): Result<OneRosterCsvRosteringPackage, readonly OneRosterCsvPackageDiagnostic[]> {
  const diagnostics: OneRosterCsvPackageDiagnostic[] = [];
  const rosteringPackage = assembleOneRosterCsvRosteringPackage(packageValue, diagnostics);

  if (rosteringPackage === undefined) {
    return err(diagnostics);
  }

  return ok(rosteringPackage);
}

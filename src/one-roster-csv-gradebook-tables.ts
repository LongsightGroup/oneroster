import type { GradebookPackageRecords } from "./one-roster-csv-gradebook-types.js";
import type { OneRosterCsvPackage } from "./one-roster-csv-package.js";
import type { OneRosterCsvPackageDiagnostic } from "./one-roster-csv-package-diagnostic.js";
import {
  defineProfileTables,
  tableCodec,
  iterateProfileTableRecords,
  type OneRosterCsvRecordSet,
  type OneRosterCsvRecordTableDefinition,
} from "./one-roster-csv-record-tables.js";
import type { OneRosterCsvRecordBase } from "./one-roster-csv-record-types.js";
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
import {
  categoryHeaders,
  lineItemHeaders,
  lineItemLearningObjectiveIdHeaders,
  lineItemScoreScaleHeaders,
  resultHeaders,
  resultLearningObjectiveIdHeaders,
  resultScoreScaleHeaders,
  scoreScaleHeaders,
} from "./one-roster-csv-gradebook-schema.js";
import type {
  OneRosterCategoryRecord,
  OneRosterCsvGradebookPackage,
  OneRosterCsvGradebookRecordBase,
  OneRosterCsvGradebookReferenceIndexes,
  OneRosterLineItemLearningObjectiveIdRecord,
  OneRosterLineItemRecord,
  OneRosterLineItemScoreScaleRecord,
  OneRosterResultLearningObjectiveIdRecord,
  OneRosterResultRecord,
  OneRosterResultScoreScaleRecord,
  OneRosterScoreScaleRecord,
} from "./one-roster-csv-gradebook-types.js";
import type {
  OneRosterCsvPackageWriteDiagnostic,
  OneRosterCsvWritableDataTable,
} from "./one-roster-csv-package-writer.js";

export type GradebookRecordSet<TRecord extends OneRosterCsvGradebookRecordBase> =
  OneRosterCsvRecordSet<
    OneRosterCsvGradebookPackage,
    OneRosterCsvGradebookReferenceIndexes,
    TRecord
  >;

type GradebookTableDefinition<TRecord extends OneRosterCsvGradebookRecordBase> =
  OneRosterCsvRecordTableDefinition<
    OneRosterCsvGradebookPackage,
    OneRosterCsvGradebookReferenceIndexes,
    TRecord
  >;

const gradebookProfileTables = defineProfileTables<
  OneRosterCsvGradebookPackage,
  OneRosterCsvGradebookReferenceIndexes,
  {
    readonly categories: GradebookTableDefinition<OneRosterCategoryRecord>;
    readonly lineItems: GradebookTableDefinition<OneRosterLineItemRecord>;
    readonly results: GradebookTableDefinition<OneRosterResultRecord>;
    readonly scoreScales: GradebookTableDefinition<OneRosterScoreScaleRecord>;
    readonly lineItemLearningObjectiveIds: GradebookTableDefinition<OneRosterLineItemLearningObjectiveIdRecord>;
    readonly lineItemScoreScales: GradebookTableDefinition<OneRosterLineItemScoreScaleRecord>;
    readonly resultLearningObjectiveIds: GradebookTableDefinition<OneRosterResultLearningObjectiveIdRecord>;
    readonly resultScoreScales: GradebookTableDefinition<OneRosterResultScoreScaleRecord>;
  }
>({
  categories: {
    fileName: "categories.csv",
    headers: categoryHeaders,
    getRecords: (packageValue) => packageValue.categories,
    getIndex: (indexes) => indexes.categoriesBySourcedId,
    ...tableCodec(categoryCodec),
  },
  lineItems: {
    fileName: "lineItems.csv",
    headers: lineItemHeaders,
    getRecords: (packageValue) => packageValue.lineItems,
    getIndex: (indexes) => indexes.lineItemsBySourcedId,
    ...tableCodec(lineItemCodec),
  },
  results: {
    fileName: "results.csv",
    headers: resultHeaders,
    getRecords: (packageValue) => packageValue.results,
    getIndex: (indexes) => indexes.resultsBySourcedId,
    ...tableCodec(resultCodec),
  },
  scoreScales: {
    fileName: "scoreScales.csv",
    headers: scoreScaleHeaders,
    getRecords: (packageValue) => packageValue.scoreScales,
    getIndex: (indexes) => indexes.scoreScalesBySourcedId,
    ...tableCodec(scoreScaleCodec),
  },
  lineItemLearningObjectiveIds: {
    fileName: "lineItemLearningObjectiveIds.csv",
    headers: lineItemLearningObjectiveIdHeaders,
    getRecords: (packageValue) => packageValue.lineItemLearningObjectiveIds,
    getIndex: (indexes) => indexes.lineItemLearningObjectiveIdsBySourcedId,
    ...tableCodec(lineItemLearningObjectiveIdCodec),
  },
  lineItemScoreScales: {
    fileName: "lineItemScoreScales.csv",
    headers: lineItemScoreScaleHeaders,
    getRecords: (packageValue) => packageValue.lineItemScoreScales,
    getIndex: (indexes) => indexes.lineItemScoreScalesBySourcedId,
    ...tableCodec(lineItemScoreScaleCodec),
  },
  resultLearningObjectiveIds: {
    fileName: "resultLearningObjectiveIds.csv",
    headers: resultLearningObjectiveIdHeaders,
    getRecords: (packageValue) => packageValue.resultLearningObjectiveIds,
    getIndex: (indexes) => indexes.resultLearningObjectiveIdsBySourcedId,
    ...tableCodec(resultLearningObjectiveIdCodec),
  },
  resultScoreScales: {
    fileName: "resultScoreScales.csv",
    headers: resultScoreScaleHeaders,
    getRecords: (packageValue) => packageValue.resultScoreScales,
    getIndex: (indexes) => indexes.resultScoreScalesBySourcedId,
    ...tableCodec(resultScoreScaleCodec),
  },
});

export const categoriesRecordSet: GradebookRecordSet<OneRosterCategoryRecord> =
  gradebookProfileTables.tables.categories;
export const lineItemsRecordSet: GradebookRecordSet<OneRosterLineItemRecord> =
  gradebookProfileTables.tables.lineItems;
export const resultsRecordSet: GradebookRecordSet<OneRosterResultRecord> =
  gradebookProfileTables.tables.results;
export const scoreScalesRecordSet: GradebookRecordSet<OneRosterScoreScaleRecord> =
  gradebookProfileTables.tables.scoreScales;
export const lineItemLearningObjectiveIdsRecordSet: GradebookRecordSet<OneRosterLineItemLearningObjectiveIdRecord> =
  gradebookProfileTables.tables.lineItemLearningObjectiveIds;
export const lineItemScoreScalesRecordSet: GradebookRecordSet<OneRosterLineItemScoreScaleRecord> =
  gradebookProfileTables.tables.lineItemScoreScales;
export const resultLearningObjectiveIdsRecordSet: GradebookRecordSet<OneRosterResultLearningObjectiveIdRecord> =
  gradebookProfileTables.tables.resultLearningObjectiveIds;
export const resultScoreScalesRecordSet: GradebookRecordSet<OneRosterResultScoreScaleRecord> =
  gradebookProfileTables.tables.resultScoreScales;

/** Parse every registered gradebook table from a normalized CSV package. */
export function parseGradebookPackageRecords(
  packageValue: OneRosterCsvPackage,
  diagnostics: OneRosterCsvPackageDiagnostic[],
): GradebookPackageRecords {
  return gradebookProfileTables.parsePackageRecords(packageValue, diagnostics);
}

/** Build sourcedId lookup indexes for every registered gradebook table. */
export const buildGradebookReferenceIndexes = gradebookProfileTables.buildReferenceIndexes;

/** Write every registered gradebook table into package-ready CSV tables. */
export function writeGradebookPackageTables(
  packageValue: OneRosterCsvGradebookPackage,
  diagnostics: OneRosterCsvPackageWriteDiagnostic[],
): readonly OneRosterCsvWritableDataTable[] {
  return gradebookProfileTables.writePackageTables(packageValue, diagnostics);
}

/** Iterate every registered gradebook table and its typed records. */
export function iterateGradebookPackageTables(
  gradebookPackage: OneRosterCsvGradebookPackage,
): ReadonlyArray<{
  readonly key: keyof GradebookPackageRecords;
  readonly records: ReadonlyArray<OneRosterCsvRecordBase>;
}> {
  return iterateProfileTableRecords(gradebookProfileTables, gradebookPackage);
}

/** Prepare gradebook rows for incremental encoding. */
export const planGradebookTables = gradebookProfileTables.planPackageTables;

/** Create independent table storage for streamed validation. */
export const openGradebookTables = gradebookProfileTables.openTables;

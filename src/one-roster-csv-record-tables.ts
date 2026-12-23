import { ok, err, type Result } from "./result.js";
import type { EncodedRow, RecordCodec } from "./one-roster-csv-record-row.js";
import { orderedCells } from "./one-roster-csv-record-cell-write.js";
import * as Effect from "effect/Effect";
import {
  packageDiagnostic,
  type OneRosterCsvPackageDiagnostic,
} from "./one-roster-csv-package-diagnostic.js";
import type { OneRosterCsvPackage } from "./one-roster-csv-package.js";
import type { OneRosterCsvDataFileName } from "./one-roster-csv-file.js";
import {
  isOneRosterMetadataHeader,
  oneRosterMetadataHeaderPrefix,
} from "./one-roster-csv-metadata.js";
import type { OneRosterGuid } from "./one-roster-csv-primitive.js";
import type { OneRosterCsvRecordRowContext } from "./one-roster-csv-record-context.js";
import { validateOneRosterCsvRecordHeader } from "./one-roster-csv-record-header.js";
import type { OneRosterCsvRecordBase } from "./one-roster-csv-record-types.js";
import type {
  CsvTableHeader,
  OneRosterCsvTableRow,
  OneRosterCsvTable,
} from "./one-roster-csv-table.js";
import {
  packageWriteDiagnostic,
  type OneRosterCsvPackageWriteDiagnostic,
  type OneRosterCsvWritableDataTable,
} from "./one-roster-csv-package-writer.js";

/** Typed record set descriptor for a parsed OneRoster CSV table. */
export type OneRosterCsvRecordSet<TPackage, TIndexes, TRecord extends OneRosterCsvRecordBase> = {
  readonly fileName: OneRosterCsvDataFileName;
  readonly getRecords: (packageValue: TPackage) => ReadonlyArray<TRecord>;
  readonly getIndex: (indexes: TIndexes) => ReadonlyMap<OneRosterGuid, TRecord>;
};

/** Register both directions together so the table cannot mix codecs. */
export function tableCodec<TRecord extends OneRosterCsvRecordBase>(codec: RecordCodec<TRecord>) {
  return {
    parse: codec.parse,
    encode: (record: OneRosterCsvRecordBase) => {
      // SAFETY: registry write paths only call this with records from the matching `getRecords`.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      return codec.encode(record as TRecord);
    },
  };
}

/** Typed table descriptor used to parse and serialize a OneRoster CSV table. */
export type OneRosterCsvRecordTableDefinition<
  TPackage,
  TIndexes,
  TRecord extends OneRosterCsvRecordBase,
> = OneRosterCsvRecordSet<TPackage, TIndexes, TRecord> & {
  readonly headers: readonly string[];
  readonly parse: (context: OneRosterCsvRecordRowContext) => TRecord | undefined;
  readonly encode: RecordCodec<OneRosterCsvRecordBase>["encode"];
};

type ParsedPackageRecords<
  TPackage,
  TIndexes,
  TTables extends Record<
    string,
    OneRosterCsvRecordTableDefinition<TPackage, TIndexes, OneRosterCsvRecordBase>
  >,
> = {
  readonly [K in keyof TTables]: TTables[K] extends OneRosterCsvRecordTableDefinition<
    TPackage,
    TIndexes,
    infer TRecord
  >
    ? ReadonlyArray<TRecord>
    : never;
};

/** Retain the first record for each ID so later checks can run even after duplicates. */
export type ReferenceIndexBuild<TIndexes> = Effect.Effect<{
  readonly indexes: TIndexes;
  readonly diagnostics: readonly OneRosterCsvPackageDiagnostic[];
}>;

/** Header and row encoders for a table whose metadata and mode have been checked. */
export type CsvTablePlan = Omit<OneRosterCsvWritableDataTable, "rows"> & {
  readonly rows: () => IterableIterator<
    Result<readonly string[], OneRosterCsvPackageWriteDiagnostic>
  >;
};

/** Registry of typed profile tables with shared parse and index builders. */
export type OneRosterCsvProfileTableRegistry<
  TPackage,
  TIndexes,
  TTables extends Record<
    string,
    OneRosterCsvRecordTableDefinition<TPackage, TIndexes, OneRosterCsvRecordBase>
  >,
> = {
  readonly tables: TTables;
  openTables(this: void): {
    readonly names: readonly OneRosterCsvDataFileName[];
    readonly begin: (
      table: CsvTableHeader,
      keepRows: boolean,
      keepIndex: boolean,
      errors: OneRosterCsvPackageDiagnostic[],
    ) =>
      | ((
          row: OneRosterCsvTableRow,
          errors: OneRosterCsvPackageDiagnostic[],
          duplicates: OneRosterCsvPackageDiagnostic[],
        ) => boolean)
      | undefined;
    readonly ids: (
      name: OneRosterCsvDataFileName,
    ) => Pick<ReadonlySet<OneRosterGuid>, "has"> | undefined;
    readonly release: (name: OneRosterCsvDataFileName) => void;
    readonly records: (
      current?: OneRosterCsvDataFileName,
    ) => ParsedPackageRecords<TPackage, TIndexes, TTables>;
    readonly indexes: () => TIndexes;
  };
  parsePackageRecords(
    packageValue: OneRosterCsvPackage,
    diagnostics: OneRosterCsvPackageDiagnostic[],
  ): ParsedPackageRecords<TPackage, TIndexes, TTables>;
  buildReferenceIndexes(this: void, packageValue: TPackage): ReferenceIndexBuild<TIndexes>;
  planPackageTables(
    this: void,
    packageValue: TPackage,
    diagnostics: OneRosterCsvPackageWriteDiagnostic[],
  ): readonly CsvTablePlan[];
  writePackageTables(
    packageValue: TPackage,
    diagnostics: OneRosterCsvPackageWriteDiagnostic[],
  ): readonly OneRosterCsvWritableDataTable[];
};

/** Iterate registered profile tables in registry key order. */
export function iterateProfileTableRecords<
  TPackage,
  TIndexes,
  const TTables extends Record<
    string,
    OneRosterCsvRecordTableDefinition<TPackage, TIndexes, OneRosterCsvRecordBase>
  >,
>(
  registry: OneRosterCsvProfileTableRegistry<TPackage, TIndexes, TTables>,
  packageValue: TPackage,
): ReadonlyArray<{
  readonly key: keyof TTables & string;
  readonly records: ReadonlyArray<OneRosterCsvRecordBase>;
}> {
  return (Object.keys(registry.tables) as (keyof TTables & string)[]).map((key) => {
    const table = registry.tables[key];

    if (table === undefined) {
      throw new Error("Registered OneRoster CSV table key was missing from its registry.");
    }

    return {
      key,
      records: table.getRecords(packageValue),
    };
  });
}

/** Register profile tables keyed by package record property and `${key}BySourcedId` index keys. */
export function defineProfileTables<
  TPackage,
  TIndexes,
  const TTables extends Record<
    string,
    OneRosterCsvRecordTableDefinition<TPackage, TIndexes, OneRosterCsvRecordBase>
  >,
>(tables: TTables): OneRosterCsvProfileTableRegistry<TPackage, TIndexes, TTables> {
  const definitions = Object.entries(tables);
  type Rows = readonly OneRosterCsvRecordBase[];
  type Index = ReadonlyMap<OneRosterGuid, OneRosterCsvRecordBase>;
  function recordsFor(
    select: (
      definition: OneRosterCsvRecordTableDefinition<TPackage, TIndexes, OneRosterCsvRecordBase>,
    ) => Rows,
  ) {
    const entries = definitions.map(([key, table]) => [key, select(table)]);
    // SAFETY: Each key and decoder come from the same typed table registry.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return Object.fromEntries(entries) as ParsedPackageRecords<TPackage, TIndexes, TTables>;
  }
  function indexesFrom(entries: readonly (readonly [string, Index])[]) {
    // SAFETY: Each registry key names its matching sourcedId index.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return Object.fromEntries(entries) as TIndexes;
  }
  return {
    tables,
    openTables() {
      const byFile = new Map(definitions.map(([, table]) => [table.fileName, table]));
      const loaded = new Map<
        OneRosterCsvDataFileName,
        { rows: Rows; current: Rows; index: Index; ids: Pick<ReadonlySet<OneRosterGuid>, "has"> }
      >();
      const empty: Index = new Map();
      return {
        names: [...byFile.keys()],
        begin(table, keepRows, keepIndex, errors) {
          const name = table.fileName;
          const definition = byFile.get(name);
          if (!definition) return undefined;
          const metadataHeaders = validateOneRosterCsvRecordHeader(
            table,
            definition.headers,
            errors,
          );
          if (!metadataHeaders) return undefined;
          const rows: OneRosterCsvRecordBase[] = [];
          const current: OneRosterCsvRecordBase[] = [];
          const index = new Map<OneRosterGuid, OneRosterCsvRecordBase>();
          const ids = keepIndex ? undefined : new Set<OneRosterGuid>();
          loaded.set(name, { rows, current, index, ids: ids ?? index });
          return (row, diagnostics, duplicates) => {
            const record = definition.parse({ table, row, metadataHeaders, diagnostics });
            if (!record) return false;
            current[0] = record;
            if (keepRows) rows.push(record);
            if (ids) {
              if (ids.has(record.sourcedId)) duplicates.push(duplicateDiagnostic(name, record));
              else ids.add(record.sourcedId);
            } else addRecord(index, name, record, duplicates);
            return true;
          };
        },
        ids: (name) => loaded.get(name)?.ids,
        release: (name) => loaded.delete(name),
        records: (current) =>
          recordsFor((table) => {
            const entry = loaded.get(table.fileName);
            return (table.fileName === current ? entry?.current : entry?.rows) ?? [];
          }),
        indexes: () =>
          indexesFrom(
            definitions.map(([key, table]) => [
              `${key}BySourcedId`,
              loaded.get(table.fileName)?.index ?? empty,
            ]),
          ),
      };
    },
    parsePackageRecords(packageValue, diagnostics) {
      return recordsFor((table) =>
        parseOneRosterCsvRecordTable(findTable(packageValue, table.fileName), table, diagnostics),
      );
    },
    buildReferenceIndexes(packageValue) {
      return Effect.gen(function* () {
        const diagnostics: OneRosterCsvPackageDiagnostic[] = [];
        const entries = yield* Effect.forEach(definitions, ([key, table]) =>
          Effect.sync(
            () =>
              [
                `${key}BySourcedId`,
                indexRecords(table.fileName, table.getRecords(packageValue), diagnostics),
              ] as const,
          ),
        );
        return { indexes: indexesFrom(entries), diagnostics };
      });
    },
    planPackageTables(packageValue, diagnostics) {
      return Object.values(tables).flatMap((definition) => {
        const plan = planRecordTable(definition, packageValue, diagnostics);
        return plan ? [plan] : [];
      });
    },
    writePackageTables(packageValue, diagnostics) {
      const writableTables: OneRosterCsvWritableDataTable[] = [];

      for (const key of Object.keys(tables) as (keyof TTables & string)[]) {
        // SAFETY: `key` is always a registered table entry from the same `tables` object.
        const tableDefinition = tables[key]!;
        const writableTable = writeOneRosterCsvRecordTable(
          tableDefinition,
          packageValue,
          diagnostics,
        );

        if (writableTable !== undefined) {
          writableTables.push(writableTable);
        }
      }

      return writableTables;
    },
  };
}

/** Parse a typed record table from a normalized OneRoster CSV package. */
function parseOneRosterCsvRecordTable<TPackage, TIndexes, TRecord extends OneRosterCsvRecordBase>(
  table: OneRosterCsvTable | undefined,
  tableDefinition: OneRosterCsvRecordTableDefinition<TPackage, TIndexes, TRecord>,
  diagnostics: OneRosterCsvPackageDiagnostic[],
): ReadonlyArray<TRecord> {
  if (table === undefined) {
    return [];
  }

  const metadataHeaders = validateOneRosterCsvRecordHeader(
    table,
    tableDefinition.headers,
    diagnostics,
  );

  if (metadataHeaders === undefined) {
    return [];
  }

  const records: TRecord[] = [];

  for (const row of table.rows) {
    const context: OneRosterCsvRecordRowContext = {
      table,
      row,
      metadataHeaders,
      diagnostics,
    };
    const record = tableDefinition.parse(context);

    if (record !== undefined) {
      records.push(record);
    }
  }

  return records;
}

/** Build a sourcedId index for one typed record set and report duplicate IDs. */
function indexRecords<TRecord extends OneRosterCsvRecordBase>(
  fileName: OneRosterCsvDataFileName,
  records: readonly TRecord[],
  diagnostics: OneRosterCsvPackageDiagnostic[],
): ReadonlyMap<OneRosterGuid, TRecord> {
  const index = new Map<OneRosterGuid, TRecord>();

  for (const record of records) addRecord(index, fileName, record, diagnostics);
  return index;
}

function addRecord<T extends OneRosterCsvRecordBase>(
  index: Map<OneRosterGuid, T>,
  fileName: OneRosterCsvDataFileName,
  record: T,
  diagnostics: OneRosterCsvPackageDiagnostic[],
) {
  if (index.has(record.sourcedId)) diagnostics.push(duplicateDiagnostic(fileName, record));
  else index.set(record.sourcedId, record);
}

function duplicateDiagnostic(fileName: OneRosterCsvDataFileName, record: OneRosterCsvRecordBase) {
  return packageDiagnostic({
    code: "reference.duplicate_sourced_id",
    message: "OneRoster sourcedId values must be unique within a CSV file.",
    fileName,
    rowNumber: record.rowNumber,
    field: "sourcedId",
    expected: "unique sourcedId",
    actual: "duplicate",
  });
}

function findTable(
  packageValue: OneRosterCsvPackage,
  fileName: OneRosterCsvDataFileName,
): OneRosterCsvTable | undefined {
  for (const table of packageValue.tables) {
    if (table.fileName === fileName) {
      return table;
    }
  }

  return undefined;
}

/** Write one typed record table into a package-ready CSV table. */
export function writeOneRosterCsvRecordTable<
  TPackage,
  TIndexes,
  TRecord extends OneRosterCsvRecordBase,
>(
  tableDefinition: OneRosterCsvRecordTableDefinition<TPackage, TIndexes, TRecord>,
  packageValue: TPackage,
  diagnostics: OneRosterCsvPackageWriteDiagnostic[],
): OneRosterCsvWritableDataTable | undefined {
  const plan = planRecordTable(tableDefinition, packageValue, diagnostics);
  if (!plan) return undefined;
  const rows: Array<readonly string[]> = [];
  for (const row of plan.rows()) {
    if (row._tag === "err") diagnostics.push(row.error);
    else rows.push(row.value);
  }
  return { fileName: plan.fileName, manifestMode: plan.manifestMode, rows };
}

function planRecordTable<TPackage, TIndexes, TRecord extends OneRosterCsvRecordBase>(
  tableDefinition: OneRosterCsvRecordTableDefinition<TPackage, TIndexes, TRecord>,
  packageValue: TPackage,
  diagnostics: OneRosterCsvPackageWriteDiagnostic[],
): CsvTablePlan | undefined {
  const records = tableDefinition.getRecords(packageValue);

  if (records.length === 0) {
    // Empty typed tables are omitted from output; manifest mode stays absent.
    return undefined;
  }

  const manifestMode = tableRecordMode(records);

  if (manifestMode === undefined) {
    diagnostics.push(
      packageWriteDiagnostic({
        code: "write.mixed_lifecycle_modes",
        message: "OneRoster CSV writer requires one lifecycle mode per output file.",
        fileName: tableDefinition.fileName,
        field: "status",
        expected: "one lifecycle mode",
        actual: "mixed lifecycle modes",
      }),
    );
    return undefined;
  }

  const metadataHeaders = collectMetadataHeaders(tableDefinition, records, diagnostics);

  if (metadataHeaders === undefined) {
    return undefined;
  }

  return {
    fileName: tableDefinition.fileName,
    manifestMode,
    *rows() {
      yield ok([...tableDefinition.headers, ...metadataHeaders]);
      for (const record of records) {
        yield encodedRecordRow(
          tableDefinition.fileName,
          tableDefinition.headers,
          metadataHeaders,
          record,
          tableDefinition.encode(record),
        );
      }
    },
  };
}

/** Project a checked record to the declared columns with its source location on failure. */
export function encodedRecordRow(
  fileName: OneRosterCsvDataFileName,
  headers: readonly string[],
  metadataHeaders: readonly string[],
  record: OneRosterCsvRecordBase,
  columns: EncodedRow,
): Result<readonly string[], OneRosterCsvPackageWriteDiagnostic> {
  if (columns._tag === "err")
    return err(
      packageWriteDiagnostic({
        code: "write.invalid_record",
        field: columns.error,
        message: "OneRoster CSV record does not match its table schema.",
        fileName,
        rowNumber: record.rowNumber,
      }),
    );
  return ok([
    ...orderedCells(headers, columns.value),
    ...metadataHeaders.map((header) => record.metadata[header] ?? ""),
  ]);
}

function tableRecordMode(
  records: ReadonlyArray<OneRosterCsvRecordBase>,
): "bulk" | "delta" | undefined {
  const firstRecord = records[0];

  if (firstRecord === undefined) {
    return undefined;
  }

  const mode = firstRecord.lifecycle.mode;

  for (const record of records) {
    if (record.lifecycle.mode !== mode) {
      return undefined;
    }
  }

  return mode;
}

function collectMetadataHeaders<TPackage, TIndexes, TRecord extends OneRosterCsvRecordBase>(
  tableDefinition: OneRosterCsvRecordTableDefinition<TPackage, TIndexes, TRecord>,
  records: ReadonlyArray<TRecord>,
  diagnostics: OneRosterCsvPackageWriteDiagnostic[],
): readonly string[] | undefined {
  const metadataHeaders = new Set<string>();
  let valid = true;

  for (const record of records) {
    for (const key of Object.keys(record.metadata)) {
      if (!isOneRosterMetadataHeader(key)) {
        valid = false;
        diagnostics.push(
          packageWriteDiagnostic({
            code: "write.invalid_metadata_header",
            message: "OneRoster CSV metadata keys must be metadata-prefixed headers.",
            fileName: tableDefinition.fileName,
            rowNumber: record.rowNumber,
            expected: `${oneRosterMetadataHeaderPrefix}*`,
            actual: "invalid metadata header",
          }),
        );
        continue;
      }

      metadataHeaders.add(key);
    }
  }

  if (!valid) {
    return undefined;
  }

  return [...metadataHeaders].toSorted();
}

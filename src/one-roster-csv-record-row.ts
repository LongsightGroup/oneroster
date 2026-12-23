import type { Issue } from "effect/SchemaIssue";
import { ok, err, type Result } from "./result.js";
import { encodeResult, encodeUnknownResult } from "effect/SchemaParser";
import type { OneRosterCsvRecordBase } from "./one-roster-csv-record-types.js";
import * as Schema from "effect/Schema";
import type { OneRosterCsvRecordRowContext } from "./one-roster-csv-record-context.js";
import {
  encodeCommonRecordFields,
  parseCommonRecordFields,
} from "./one-roster-csv-record-lifecycle.js";
import {
  CellIssue,
  decodeColumns,
  decodeFlatColumns,
  type FlatColumns,
} from "./one-roster-csv-record-cell-access.js";
import { stringList } from "./one-roster-csv-record-field-parsers.js";

/** Keep the positional check local to the pair so unrelated field errors cannot suppress it. */
export const subjectLists = Schema.Struct({
  subjects: stringList.optional,
  subjectCodes: stringList.optional,
}).check(
  Schema.makeFilter(
    ({ subjects, subjectCodes }) =>
      subjects.length === subjectCodes.length || {
        path: ["subjectCodes"],
        issue: new CellIssue({
          code: "row.invalid_list",
          message: "OneRoster subjects and subjectCodes must contain the same number of items.",
          expected: "one subjectCode for each subject in the same order",
          actual: "mismatched item counts",
        }),
      },
  ),
);

type Columns = Readonly<Record<string, string>>;

/** Successful named cells or the first invalid column, without the source row. */
export type EncodedRow = Result<Columns, string | undefined>;

function issueField(issue: Issue, field?: string): string | undefined {
  switch (issue._tag) {
    case "Pointer": {
      const key = issue.path.at(-1);
      return issueField(issue.issue, typeof key === "string" ? key : field);
    }
    case "Composite":
      return issueField(issue.issues[0], field);
    case "Filter":
    case "Encoding":
      return issueField(issue.issue, field);
    default:
      return field;
  }
}

/** A table's paired decoder and encoder, excluding metadata extension columns. */
export type RecordCodec<T extends OneRosterCsvRecordBase> = {
  readonly parse: (context: OneRosterCsvRecordRowContext) => T | undefined;
  readonly encode: (record: T) => EncodedRow;
};

/** Compile both directions of a table's column schema once. */
export function defineRecord<S extends Schema.ConstraintCodec<object, Columns> & FlatColumns>(
  schema: S,
) {
  const decode = decodeFlatColumns(schema);
  const encode = encodeResult(schema);
  return recordCodec<S["Type"]>(decode, (record) => {
    const result = encode(record);
    return result._tag === "Success" ? ok(result.success) : err(issueField(result.failure));
  });
}

/** Group related subject cells for validation in both directions, keeping the public row flat. */
export function defineSubjectRecord<
  S extends Schema.ConstraintCodec<
    { readonly subjectLists: typeof subjectLists.Type },
    { readonly subjectLists: typeof subjectLists.Encoded }
  >,
  A extends typeof subjectLists.Type,
>(schema: S, project: (fields: S["Type"]) => A) {
  const decode = decodeColumns(schema);
  const encode = encodeUnknownResult(schema);
  return recordCodec<A>(
    (context) => {
      const cells = context.row.valuesByHeader;
      const fields = decode(context, { ...cells, subjectLists: cells });
      return fields === undefined ? undefined : project(fields);
    },
    (record) => {
      const result = encode({ ...record, subjectLists: record });
      if (result._tag === "Failure") return err(issueField(result.failure));
      const { subjectLists: pair, ...fields } = result.success;
      return ok({ ...fields, ...pair });
    },
  );
}

function recordCodec<A extends object>(
  decode: (context: OneRosterCsvRecordRowContext) => A | undefined,
  encode: (record: A) => EncodedRow,
): RecordCodec<OneRosterCsvRecordBase & A> {
  return {
    parse(context) {
      // Run both groups even when the common fields fail.
      const common = parseCommonRecordFields(context);
      const fields = decode(context);
      if (common === undefined || fields === undefined) return undefined;
      return { ...common, ...fields };
    },
    encode(record) {
      const common = encodeCommonRecordFields(record);
      if (common._tag === "Failure") return err(issueField(common.failure));
      const fields = encode(record);
      return fields._tag === "err" ? fields : ok({ ...common.success, ...fields.value });
    },
  };
}

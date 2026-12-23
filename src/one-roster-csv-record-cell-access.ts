import * as Getter from "effect/SchemaGetter";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as SchemaIssue from "effect/SchemaIssue";
import { decodeUnknownResult } from "effect/SchemaParser";
import {
  packageDiagnostic,
  type OneRosterCsvPackageDiagnosticCode,
} from "./one-roster-csv-package-diagnostic.js";
import type { OneRosterCsvRecordRowContext } from "./one-roster-csv-record-context.js";

type CellProblem = {
  readonly code: Extract<OneRosterCsvPackageDiagnosticCode, `row.${string}`>;
  readonly message: string;
  readonly expected: string;
  readonly actual: string;
};

/** Carry only safe binding diagnostics through the schema issue tree. */
export class CellIssue extends SchemaIssue.InvalidValue {
  readonly problem: CellProblem;
  readonly count: number;
  constructor(problem: CellProblem, count = 1) {
    super();
    this.problem = problem;
    this.count = count;
  }
}

/** Bind a cell's CSV text parser and formatter to its decoded value schema. */
export function cell<A>(
  target: Schema.Codec<A, A>,
  parse: (value: string) => A | CellIssue,
  format: (value: A) => string = (value) => (value === undefined ? "" : String(value)),
) {
  const codec = Schema.String.pipe(
    Schema.decodeTo(target, {
      decode: Getter.transformEffect((input: string) => {
        const result = parse(input);
        return result instanceof CellIssue ? Effect.fail(result) : Effect.succeed(result);
      }),
      encode: Getter.transform(format),
    }),
  );
  return Object.assign(codec, { parseCell: parse });
}

/** Flat tables use only the bidirectional cells created above. */
export type FlatColumns = {
  readonly fields: Readonly<Record<string, { readonly parseCell: (text: string) => unknown }>>;
};

/** Run the codec's own transformations into a fresh record, then check its decoded schema. */
export function decodeFlatColumns<S extends Schema.ConstraintDecoder<object> & FlatColumns>(
  schema: S,
) {
  const columns = Object.entries(schema.fields).map(([name, codec]) => ({
    name,
    parse: codec.parseCell,
  }));
  // Reserve all slots in schema order without sharing any decoded values between rows.
  const shape = Object.fromEntries(columns.map(({ name }) => [name, undefined]));
  const valid = Schema.is(schema);
  const diagnose = decodeColumns(schema);
  function populate(input: Readonly<Record<string, string>>, record: Record<string, unknown>) {
    for (const { name, parse } of columns) {
      const text = input[name];
      if (typeof text !== "string" || !Object.hasOwn(input, name)) return false;
      const value = parse(text);
      if (value instanceof CellIssue) return false;
      record[name] = value;
    }
    return true;
  }

  return (context: OneRosterCsvRecordRowContext): S["Type"] | undefined => {
    const input = context.row.valuesByHeader;
    const fields = { ...shape };
    // Keep the full codec as the authority for all failures and their ordering.
    return populate(input, fields) && valid(fields) ? fields : diagnose(context, input);
  };
}

/** Compile a column group once and translate all failures in schema order. */
export function decodeColumns<S extends Schema.ConstraintDecoder<unknown>>(schema: S) {
  const decode = decodeUnknownResult(schema, { errors: "all" });
  return (context: OneRosterCsvRecordRowContext, input: unknown): S["Type"] | undefined => {
    const result = decode(input);
    if (result._tag === "Success") return result.success;
    report(context, result.failure, "");
    return undefined;
  };
}

function report(
  context: OneRosterCsvRecordRowContext,
  issue: SchemaIssue.Issue,
  field: string,
): void {
  const location = { fileName: context.table.fileName, rowNumber: context.row.rowNumber, field };
  if (issue instanceof CellIssue) {
    for (let i = 0; i < issue.count; i++)
      context.diagnostics.push(packageDiagnostic({ ...location, ...issue.problem }));
    return;
  }
  switch (issue._tag) {
    case "Composite":
      for (const child of issue.issues) report(context, child, field);
      return;
    case "Encoding":
    case "Filter":
      report(context, issue.issue, field);
      return;
    case "Pointer":
      report(context, issue.issue, String(issue.path.at(-1)));
      return;
    case "InvalidType":
    case "MissingKey":
    case "InvalidValue":
      context.diagnostics.push(
        packageDiagnostic({
          ...location,
          code: "schema.missing_header",
          message: "OneRoster CSV table is missing a spec-defined header.",
        }),
      );
      return;
    default:
      throw new Error("Unexpected OneRoster CSV column schema issue.");
  }
}

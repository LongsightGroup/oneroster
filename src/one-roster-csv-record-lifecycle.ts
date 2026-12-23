import { encodeResult } from "effect/SchemaParser";
import * as Schema from "effect/Schema";
import { cell, CellIssue, decodeFlatColumns } from "./one-roster-csv-record-cell-access.js";
import { guidCell } from "./one-roster-csv-record-field-parsers.js";
import { parseOneRosterDateTime, isDateTime } from "./one-roster-csv-primitive.js";
import type {
  OneRosterCsvCommonRecordFields,
  OneRosterCsvRecordRowContext,
} from "./one-roster-csv-record-context.js";
import type { OneRosterCsvRowLifecycle } from "./one-roster-csv-record-types.js";

function blank(field: string) {
  return cell(Schema.Literal(""), (value) =>
    value === ""
      ? value
      : new CellIssue({
          code: "row.field_forbidden_in_bulk",
          message: `Bulk OneRoster CSV rows must leave ${field} blank.`,
          expected: "blank",
          actual: "present",
        }),
  );
}

function required(field: string, expected: string) {
  return new CellIssue({
    code: "row.field_required_in_delta",
    message: `Delta OneRoster CSV rows must include ${field}.`,
    expected,
    actual: "empty",
  });
}

const bulkSchema = Schema.Struct({
  sourcedId: guidCell.required,
  status: blank("status"),
  dateLastModified: blank("dateLastModified"),
});

const statusSchema = Schema.Literals(["active", "tobedeleted"]);
const isStatus = Schema.is(statusSchema);
const deltaSchema = Schema.Struct({
  sourcedId: guidCell.required,
  status: cell(statusSchema, (value) => {
    if (value === "") return required("status", "active|tobedeleted");
    return isStatus(value)
      ? value
      : new CellIssue({
          code: "row.invalid_enum",
          message: "Delta OneRoster CSV status must be active or tobedeleted.",
          expected: "active|tobedeleted",
          actual: "invalid value",
        });
  }),
  dateLastModified: cell(Schema.declare(isDateTime), (value) => {
    if (value === "") return required("dateLastModified", "YYYY-MM-DDTHH:MM:SS.sssZ");
    return (
      parseOneRosterDateTime(value) ??
      new CellIssue({
        code: "row.invalid_datetime",
        message: "OneRoster DateTime values must match YYYY-MM-DDTHH:MM:SS.sssZ.",
        expected: "YYYY-MM-DDTHH:MM:SS.sssZ",
        actual: "invalid value",
      })
    );
  }),
});

const bulk = decodeFlatColumns(bulkSchema);
const delta = decodeFlatColumns(deltaSchema);
const encodeBulk = encodeResult(bulkSchema);
const encodeDelta = encodeResult(deltaSchema);

/** Encode lifecycle fields using the same manifest-specific schemas as the reader. */
export function encodeCommonRecordFields({ sourcedId, lifecycle }: OneRosterCsvCommonRecordFields) {
  return lifecycle.mode === "bulk"
    ? encodeBulk({ sourcedId, status: "", dateLastModified: "" })
    : encodeDelta({
        sourcedId,
        status: lifecycle.status,
        dateLastModified: lifecycle.dateLastModified,
      });
}

/** Decode the shared columns according to the manifest and preserve metadata verbatim. */
export function parseCommonRecordFields(
  context: OneRosterCsvRecordRowContext,
): OneRosterCsvCommonRecordFields | undefined {
  const { valuesByHeader, rowNumber } = context.row;
  const decoded = context.table.manifestMode === "bulk" ? bulk(context) : delta(context);
  if (decoded === undefined) return undefined;
  const lifecycle: OneRosterCsvRowLifecycle =
    decoded.status === ""
      ? { mode: "bulk" }
      : { mode: "delta", status: decoded.status, dateLastModified: decoded.dateLastModified };
  const metadata: Record<string, string> = {};
  for (const header of context.metadataHeaders) {
    const value = valuesByHeader[header];
    if (value !== undefined) metadata[header] = value;
  }
  return { rowNumber, sourcedId: decoded.sourcedId, lifecycle, metadata };
}

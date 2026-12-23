import * as Schema from "effect/Schema";
import type { Result } from "../../result.js";
import type { OneRosterV1p2PayloadDiagnostic } from "./json-value.js";
import { fixedToken, payloadParser } from "./entity-schema.js";
import { parseOneRosterV1p2LifecycleStatusAt } from "./primitive.js";
import type { OneRosterV1p2LifecycleStatus } from "./primitive.js";
export type { OneRosterV1p2LifecycleStatus } from "./primitive.js";

/** The status major code vocabulary. */
export type OneRosterV1p2StatusCodeMajor = "success" | "processing" | "failure" | "unsupported";

/** The status severity vocabulary. */
export type OneRosterV1p2StatusSeverity = "status" | "warning" | "error";

/** Code-minor values used by the published v1.2 service bindings. */
export type OneRosterV1p2StatusCodeMinorValue =
  | "fullsuccess"
  | "invalid_filter_field"
  | "invalid_selection_field"
  | "invaliddata"
  | "unauthorisedrequest"
  | "forbidden"
  | "server_busy"
  | "unknownobject"
  | "internal_server_error"
  | "deletefailure"
  | "invalid_sort_field"
  | "unsupported";

/** One minor status field in an `imsx_CodeMinor` object. */
export interface OneRosterV1p2StatusCodeMinorField {
  readonly imsx_codeMinorFieldName: string;
  readonly imsx_codeMinorFieldValue: OneRosterV1p2StatusCodeMinorValue;
}

/** The `imsx_CodeMinor` status container. */
export interface OneRosterV1p2StatusCodeMinor {
  readonly imsx_codeMinorField: ReadonlyArray<OneRosterV1p2StatusCodeMinorField>;
}

/** A OneRoster `imsx_StatusInfo` value. */
export interface OneRosterV1p2StatusInfo {
  readonly imsx_codeMajor: OneRosterV1p2StatusCodeMajor;
  readonly imsx_severity: OneRosterV1p2StatusSeverity;
  readonly imsx_description?: string;
  readonly imsx_CodeMinor?: OneRosterV1p2StatusCodeMinor;
}

type Diagnostics = ReadonlyArray<OneRosterV1p2PayloadDiagnostic>;

/** Parse the entity lifecycle status. */
export function parseOneRosterV1p2LifecycleStatus(
  input: unknown,
  path = "$",
): Result<OneRosterV1p2LifecycleStatus, Diagnostics> {
  return parseOneRosterV1p2LifecycleStatusAt(input, path);
}

const minorField = Schema.Struct({
  imsx_codeMinorFieldName: Schema.NonEmptyString,
  imsx_codeMinorFieldValue: fixedToken(
    "fullsuccess",
    "invalid_filter_field",
    "invalid_selection_field",
    "invaliddata",
    "unauthorisedrequest",
    "forbidden",
    "server_busy",
    "unknownobject",
    "internal_server_error",
    "deletefailure",
    "invalid_sort_field",
    "unsupported",
  ),
});
const statusSchema = Schema.Struct({
  imsx_codeMajor: fixedToken("success", "processing", "failure", "unsupported"),
  imsx_severity: fixedToken("status", "warning", "error"),
  imsx_description: Schema.optionalKey(Schema.NonEmptyString),
  imsx_CodeMinor: Schema.optionalKey(
    Schema.Struct({ imsx_codeMinorField: Schema.Array(minorField).check(Schema.isNonEmpty()) }),
  ),
});
const decodeStatus = payloadParser(statusSchema);
const decodeHttpStatus = payloadParser(
  Schema.Union([Schema.Struct({ imsx_StatusInfo: statusSchema }), statusSchema]),
);

/** HTTP failures may carry a provider status envelope or a bare status object. */
export function readHttpStatusInfo(input: unknown): OneRosterV1p2StatusInfo | undefined {
  const decoded = decodeHttpStatus(input, "$");
  if (decoded._tag === "err") return undefined;
  return "imsx_StatusInfo" in decoded.value ? decoded.value.imsx_StatusInfo : decoded.value;
}

/** Parse an `imsx_StatusInfo` payload from an unknown JSON value. */
export function parseOneRosterV1p2StatusInfo(
  input: unknown,
): Result<OneRosterV1p2StatusInfo, Diagnostics> {
  return decodeStatus(input, "$.imsx_StatusInfo");
}

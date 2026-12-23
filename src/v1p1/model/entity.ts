import { err, ok, type Result } from "../../result.js";
import {
  diagnostic,
  parseOneRosterV1p1StringAt,
  type OneRosterV1p1DateTime,
  type OneRosterV1p1JsonValue,
  type OneRosterV1p1LifecycleStatus,
  type OneRosterV1p1PayloadDiagnostic,
  type OneRosterV1p1SourcedId,
} from "./primitive.js";

/** Common fields on OneRoster 1.1 entities. */
export interface OneRosterV1p1EntityBase {
  readonly sourcedId: OneRosterV1p1SourcedId;
  readonly status: OneRosterV1p1LifecycleStatus;
  readonly dateLastModified: OneRosterV1p1DateTime;
  readonly metadata?: Readonly<Record<string, OneRosterV1p1JsonValue>>;
}

type Diagnostics = ReadonlyArray<OneRosterV1p1PayloadDiagnostic>;

/** Parse the 1.1 lifecycle vocabulary. */
export function parseStatusAt(
  input: unknown,
  path: string,
): Result<OneRosterV1p1LifecycleStatus, Diagnostics> {
  const value = parseOneRosterV1p1StringAt(input, path);
  if (value._tag === "err") return value;
  return value.value === "active" || value.value === "tobedeleted"
    ? ok(value.value)
    : err([diagnostic("payload.invalid_value", path, "The lifecycle status is invalid.")]);
}

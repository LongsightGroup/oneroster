import type { Result } from "../../result.js";
import type { OneRosterV1p2PayloadDiagnostic, OneRosterV1p2JsonValue } from "./json-value.js";
import type {
  OneRosterV1p2DateTime,
  OneRosterV1p2SourcedId,
  OneRosterV1p2LifecycleStatus,
} from "./primitive.js";

/** Common fields present on every OneRoster 1.2 REST entity. */
export interface OneRosterV1p2EntityBase {
  readonly sourcedId: OneRosterV1p2SourcedId;
  readonly status: OneRosterV1p2LifecycleStatus;
  readonly dateLastModified: OneRosterV1p2DateTime;
  readonly metadata?: Readonly<Record<string, OneRosterV1p2JsonValue>>;
}

type Diagnostics = ReadonlyArray<OneRosterV1p2PayloadDiagnostic>;

/** Synchronous public entity parser with versioned payload diagnostics. */
export type RootParser<T> = (input: unknown) => Result<T, Diagnostics>;

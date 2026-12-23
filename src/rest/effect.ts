import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import { err, ok, type Result } from "../result.js";

export { fromResult as fromRestResult } from "../effect-result.js";

/** Run at a public promise boundary. Only expected failures and interruption become results. */
export async function runRestEffect<A, E>(
  program: Effect.Effect<A, E>,
  signal: AbortSignal,
  cancelled: () => E,
): Promise<Result<A, E>> {
  if (signal.aborted) return err(cancelled());
  const exit = await Effect.runPromiseExit(program, { signal });
  if (exit._tag === "Success") return ok(exit.value);
  if (Cause.hasInterruptsOnly(exit.cause)) return err(cancelled());
  const failure = Cause.findError(exit.cause);
  if (failure._tag === "Success") return err(failure.success);
  throw Cause.squash(exit.cause);
}

/** Recognize the Web Platform's standard abort failure shape. */
export function isOneRosterRestAbortCause(cause: unknown): boolean {
  return (
    typeof cause === "object" && cause !== null && "name" in cause && cause.name === "AbortError"
  );
}

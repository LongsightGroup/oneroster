import * as Effect from "effect/Effect";
import { err, ok, type Result } from "./result.js";

/** Lift a checked library result into the typed error channel. */
export function fromResult<A, E>(result: Result<A, E>): Effect.Effect<A, E> {
  return result._tag === "ok" ? Effect.succeed(result.value) : Effect.fail(result.error);
}

/** Run a synchronous program, leaving defects outside the public diagnostic channel. */
export function runSyncResult<A, E>(program: Effect.Effect<A, E>): Result<A, E> {
  const result = Effect.runSync(Effect.result(program));
  return result._tag === "Success" ? ok(result.success) : err(result.failure);
}

/** Run an asynchronous program with the library's checked result boundary. */
export async function runPromiseResult<A, E>(program: Effect.Effect<A, E>): Promise<Result<A, E>> {
  const result = await Effect.runPromise(Effect.result(program));
  return result._tag === "Success" ? ok(result.success) : err(result.failure);
}

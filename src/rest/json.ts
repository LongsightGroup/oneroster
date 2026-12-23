import * as Effect from "effect/Effect";
import { isOneRosterRestAbortCause } from "./effect.js";

/** Keep body read failures distinct from JSON syntax errors without retaining rejected data. */
export function readRestJson(
  message: Request | Response,
): Effect.Effect<unknown, "abort" | "read" | "syntax"> {
  return Effect.gen(function* () {
    const text = yield* Effect.tryPromise({
      try: () => message.text(),
      catch: (cause): "abort" | "read" => (isOneRosterRestAbortCause(cause) ? "abort" : "read"),
    });
    return yield* parseRestJson(text);
  });
}

/** Parse a buffered body without exposing the engine's syntax error or raw input. */
export function parseRestJson(text: string): Effect.Effect<unknown, "syntax"> {
  return Effect.try({
    try: (): unknown => JSON.parse(text),
    catch: () => "syntax" as const,
  });
}

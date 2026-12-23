import * as Stream from "effect/Stream";
async function* iterableChunks<A>(source: AsyncIterable<A> | Iterable<A>) {
  yield* source;
}

/** Adapt a pull-based byte or text source, releasing ownership on failure or early return. */
export function sourceChunks<A extends string | Uint8Array, E>(
  source: A | AsyncIterable<A> | Iterable<A> | ReadableStream<A>,
  onError: () => E,
): Stream.Stream<A, E> {
  if (typeof source === "string" || source instanceof Uint8Array) return Stream.make(source);
  if (typeof source === "object" && "getReader" in source) {
    if (source.locked) return Stream.fail(onError());
    return Stream.fromReadableStream({ evaluate: () => source, onError });
  }
  return Stream.fromAsyncIterable(iterableChunks(source), onError);
}

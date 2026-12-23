import * as Stream from "effect/Stream";
import { err, ok, type Result } from "./result.js";
import { ZipBuffer } from "./zip-directory.js";
import { zipPieces } from "./zip-pieces.js";
import type { ZipEntry, ZipReadOptions, ZipDiagnostic } from "./zip.js";

/** ZIP bytes supplied directly or incrementally by a Web stream or iterable. */
export type ZipSource =
  | Uint8Array
  | ReadableStream<Uint8Array>
  | Iterable<Uint8Array>
  | AsyncIterable<Uint8Array>;

/** Yield complete files in archive order. Consume through EOF to check the final directory. */
export function streamZipEntries(
  source: ZipSource,
  options: ZipReadOptions = {},
): AsyncIterable<Result<ZipEntry, ZipDiagnostic>> {
  return Stream.toAsyncIterable(
    zipPieces(source, options).pipe(
      Stream.mapAccum(
        () => new ZipBuffer(),
        (buffer, piece) => {
          buffer.append(piece.bytes);
          if (!piece.final) return [buffer, []];
          return [new ZipBuffer(), [ok({ path: piece.path, bytes: buffer.view() })]];
        },
      ),
      Stream.catch((error) => Stream.make(err(error))),
    ),
  );
}

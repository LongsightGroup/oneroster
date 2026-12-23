import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import { Unzip, UnzipInflate, ZipPassThrough } from "fflate";
import { sourceChunks } from "./input-stream.js";
import {
  checkZipInputSize,
  resolveZipReadLimits,
  zipEntryGuard,
  type ZipDiagnostic,
  type ZipReadOptions,
} from "./zip.js";
import type { ZipSource } from "./zip-stream.js";
import { validZipDirectory, ZipBuffer, type EntryInfo } from "./zip-directory.js";

/** A checked portion of the current root file, in local header order. */
export type ZipPiece = {
  readonly path: string;
  readonly bytes: Uint8Array;
  readonly final: boolean;
};
const invalid = (): ZipDiagnostic => ({
  _tag: "ZipDiagnostic",
  code: "zip.invalid_archive",
  message: "ZIP archive could not be read.",
});

// Bound the amount fflate can inflate in one synchronous push, even for one huge input chunk.
function* slices(bytes: Uint8Array) {
  for (let pos = 0; pos < bytes.length; pos += 4096) yield bytes.subarray(pos, pos + 4096);
}

/** Track actual inflated bytes before passing any output to downstream consumers. */
export function zipPieces(
  source: ZipSource,
  options: ZipReadOptions,
): Stream.Stream<ZipPiece, ZipDiagnostic> {
  return Stream.suspend(() => {
    const limits = resolveZipReadLimits(options.limits);
    const guard = zipEntryGuard(limits);
    let compressed = 0;
    let failure: ZipDiagnostic | undefined;
    let active = false;
    let tail = new ZipBuffer();
    const entries = new Map<string, EntryInfo>();
    let pending: ZipPiece[] = [];
    const unzip = new Unzip((file) => {
      if (failure) return;
      if (active) {
        failure = invalid();
        return;
      }
      const path = file.name;
      failure = guard.begin(path);
      if (failure) return;
      active = true;
      tail = new ZipBuffer();
      // Use fflate's pass-through checksum without recompressing the output.
      const checksum = new ZipPassThrough(path);
      checksum.ondata = () => {};
      file.ondata = (error, bytes, final) => {
        if (failure) return;
        if (error) {
          failure = invalid();
          return;
        }
        failure = guard.add(bytes.length);
        if (failure) return;
        checksum.push(bytes, final);
        if (final) {
          if (file.originalSize !== undefined && file.originalSize !== checksum.size) {
            failure = invalid();
            return;
          }
          entries.set(path, {
            crc: checksum.crc >>> 0,
            size: checksum.size,
            method: file.compression,
            compressed: file.size,
          });
          active = false;
        }
        if (bytes.length || final) pending.push({ path, bytes, final });
      };
      file.start();
    });
    unzip.register(UnzipInflate);

    function push(chunk: Uint8Array | undefined) {
      if (chunk !== undefined) {
        compressed += chunk.length;
        const limit = checkZipInputSize(compressed, limits);
        if (limit) return Effect.fail(limit);
      }
      const result = Effect.try({
        try: () => {
          unzip.push(chunk ?? new Uint8Array(), chunk === undefined);
          if (chunk === undefined) {
            if (active || !validZipDirectory(tail.view(), compressed, entries)) failure = invalid();
          } else if (active) {
            // A descriptor can end as the central directory signature straddles a push.
            const previous = tail.view();
            tail = new ZipBuffer();
            if (chunk.length < 4) tail.append(previous.subarray(chunk.length - 4));
            tail.append(chunk.subarray(-4));
          } else tail.append(chunk);
          const pieces = pending;
          pending = [];
          return pieces;
        },
        catch: invalid,
      });
      return Effect.flatMap(result, (pieces) =>
        failure ? Effect.fail(failure) : Effect.succeed(pieces),
      );
    }

    return sourceChunks<Uint8Array, ZipDiagnostic>(source, () => ({
      _tag: "ZipDiagnostic",
      code: "zip.read_failed",
      message: "ZIP source could not be read.",
    })).pipe(
      Stream.flatMap((bytes) => Stream.fromIteratorSucceed(slices(bytes), 1)),
      Stream.concat(Stream.make(undefined)),
      Stream.mapEffect(push),
      Stream.flattenIterable,
    );
  });
}

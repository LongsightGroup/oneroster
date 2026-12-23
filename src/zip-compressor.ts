import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import { Zip, ZipDeflate } from "fflate";

import type { OneRosterCsvFileName } from "./one-roster-csv-file.js";
import {
  packageWriteDiagnostic,
  type OneRosterCsvPackageWriteDiagnostic,
} from "./one-roster-csv-package-writer.js";
import { err, ok, type Result } from "./result.js";
import type { OneRosterCsvZipOutput } from "./zip-write-stream.js";

type Diagnostics = readonly OneRosterCsvPackageWriteDiagnostic[];
/** An output file whose contents are only pulled when its turn arrives. */
export type OutputFile = {
  readonly path: OneRosterCsvFileName;
  readonly content: Stream.Stream<Uint8Array, Diagnostics>;
};

function* blocks(bytes: Uint8Array) {
  for (let i = 0; i < bytes.length; i += 32768) yield bytes.subarray(i, i + 32768);
}

function zipFailure(): Diagnostics {
  return [
    packageWriteDiagnostic({
      code: "write.zip_failed",
      message: "OneRoster CSV package ZIP archive could not be written.",
    }),
  ];
}

// ZipDeflate calls back synchronously. Drain each push before requesting more input.
function compress(files: readonly OutputFile[]) {
  let pending: Uint8Array[] = [];
  let failed = false;
  const archive = new Zip((error, bytes) => {
    if (error) failed = true;
    else if (bytes.length) pending.push(bytes);
  });
  function emit(action: () => void) {
    return Effect.try({
      try: () => {
        action();
        const chunks = pending;
        pending = [];
        return chunks;
      },
      catch: zipFailure,
    }).pipe(
      Effect.flatMap((chunks) => (failed ? Effect.fail(zipFailure()) : Effect.succeed(chunks))),
    );
  }
  return Stream.fromIterable(files).pipe(
    Stream.flatMap(({ path, content }) =>
      Stream.suspend(() => {
        const file = new ZipDeflate(path);
        return Stream.fromEffect(emit(() => archive.add(file))).pipe(
          Stream.concat(
            content.pipe(
              Stream.flatMap((bytes) => Stream.fromIteratorSucceed(blocks(bytes), 1)),
              Stream.mapEffect((bytes) => emit(() => file.push(bytes))),
            ),
          ),
          Stream.concat(Stream.fromEffect(emit(() => file.push(new Uint8Array(), true)))),
        );
      }),
    ),
    Stream.concat(Stream.fromEffect(emit(() => archive.end()))),
    Stream.flattenIterable,
    Stream.ensuring(Effect.sync(() => archive.terminate())),
  );
}

/** Allocate one compressor per iteration and finalize only after every file succeeds. */
export function exportZip(
  prepare: () => Result<readonly OutputFile[], Diagnostics>,
): OneRosterCsvZipOutput {
  return Stream.toAsyncIterable(
    Stream.suspend(() => {
      const files = prepare();
      return files._tag === "err" ? Stream.fail(files.error) : compress(files.value);
    }).pipe(
      Stream.map((bytes) => ok(bytes)),
      Stream.catch((errors) => Stream.make(err(errors))),
    ),
  );
}

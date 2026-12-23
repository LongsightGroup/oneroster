import { exportZip } from "./zip-compressor.js";

import * as Stream from "effect/Stream";

import { sourceChunks } from "./input-stream.js";

import {
  packageWriteDiagnostic,
  validateDirectPackageEntries,
  type OneRosterCsvPackageWriteDiagnostic,
} from "./one-roster-csv-package-writer.js";
import { ok, type Result } from "./result.js";
import type { ZipSource } from "./zip-stream.js";

type Diagnostics = readonly OneRosterCsvPackageWriteDiagnostic[];
/** ZIP chunks followed by a terminal diagnostic result if export fails. */
export type OneRosterCsvZipOutput = AsyncIterable<Result<Uint8Array, Diagnostics>>;

const encoder = new TextEncoder();
/** Write catalog entries in manifest-first order, reading one byte source at a time. */
export function writeOneRosterCsvPackageZipFromEntriesStream(
  entries: readonly { readonly path: string; readonly bytes: ZipSource }[],
): OneRosterCsvZipOutput {
  return exportZip(() => {
    const checked = validateDirectPackageEntries(entries);
    if (checked._tag === "err") return checked;
    return ok(
      checked.value.map(({ path, bytes }) => ({
        path,
        content: Stream.suspend(() =>
          sourceChunks<Uint8Array, Diagnostics>(bytes, () => [
            packageWriteDiagnostic({
              code: "write.zip_source_failed",
              fileName: path,
              message: "OneRoster CSV output file could not be read.",
            }),
          ]),
        ),
      })),
    );
  });
}

/** Write UTF-8 text or byte sources directly, without parsing or normalizing CSV content. */
export function writeOneRosterCsvPackageZipFromFilesStream(
  files: Readonly<Record<string, string | ZipSource>>,
): OneRosterCsvZipOutput {
  return writeOneRosterCsvPackageZipFromEntriesStream(
    Object.entries(files).map(([path, source]) => ({
      path,
      bytes: typeof source === "string" ? textChunks(source) : source,
    })),
  );
}

function textChunks(text: string): Iterable<Uint8Array> {
  return {
    *[Symbol.iterator]() {
      let start = 0;
      while (start < text.length) {
        let end = Math.min(text.length, start + 16384);
        // Keep UTF-16 surrogate pairs together at a chunk boundary.
        if (
          end < text.length &&
          text.charCodeAt(end - 1) >= 0xd800 &&
          text.charCodeAt(end - 1) <= 0xdbff
        )
          end++;
        yield encoder.encode(text.slice(start, end));
        start = end;
      }
    },
  };
}

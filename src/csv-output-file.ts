import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import { writeCsvRow } from "./csv-write.js";
import type { OneRosterCsvFileName } from "./one-roster-csv-file.js";
import {
  packageWriteDiagnosticFromCsv,
  type OneRosterCsvPackageWriteDiagnostic,
  type OneRosterCsvWriteOptions,
} from "./one-roster-csv-package-writer.js";
import type { OutputFile } from "./zip-compressor.js";

const encoder = new TextEncoder();

/** Batch complete CSV lines while preserving row numbers and separators across flushes. */
export function csvOutputFile(
  path: OneRosterCsvFileName,
  rows: Stream.Stream<readonly string[], readonly OneRosterCsvPackageWriteDiagnostic[]>,
  options: OneRosterCsvWriteOptions,
): OutputFile {
  const content = Stream.suspend(() => {
    let text = "";
    let number = 0;
    return rows.pipe(
      Stream.concat(Stream.make(undefined)),
      Stream.mapEffect((row) => {
        if (row !== undefined) {
          const line = writeCsvRow(row, ++number);
          if (line._tag === "err")
            return Effect.fail([packageWriteDiagnosticFromCsv(line.error, path)]);
          if (number > 1) text += options.lineEnding ?? "\n";
          text += line.value;
          if (text.length < 16384) return Effect.succeed(undefined);
        }
        const bytes = text.length ? encoder.encode(text) : undefined;
        text = "";
        return Effect.succeed(bytes);
      }),
      Stream.filter((bytes) => bytes !== undefined),
    );
  });
  return { path, content };
}

import { sourceChunks } from "./input-stream.js";
import * as Stream from "effect/Stream";
import type { CsvSource } from "./csv-stream.js";
import type { CsvParseDiagnostic, CsvParseOptions } from "./csv.js";
import { createCsvTokenizer, decodeCsvUtf8 } from "./csv-tokenizer.js";
import { err, type Result } from "./result.js";

const maxBlockBytes = 16 * 1024;

type Row = Result<readonly string[], CsvParseDiagnostic>;

/** Pull bounded batches of rows while keeping scanner state local to the subscription. */
export function csvRows(source: CsvSource, options: CsvParseOptions): Stream.Stream<Row> {
  return Stream.suspend(() => {
    const { scan, readFailure } = createCsvScanner(options);
    const input = sourceChunks<Uint8Array | string, CsvParseDiagnostic>(source, readFailure);

    return input.pipe(
      Stream.concat(Stream.make(undefined)),
      Stream.flatMap((chunk) => Stream.fromIteratorSucceed(scan(chunk), 64)),
      Stream.takeUntil((row) => row._tag === "err"),
      Stream.catch((error) => Stream.make(err(error))),
    );
  });
}

/** Incremental byte decoder and tokenizer for a single file, including a final flush. */
export function createCsvScanner(options: CsvParseOptions) {
  const tokenizer = createCsvTokenizer(options);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  // Complete lines start at a UTF-8 boundary. Only the document decoder strips a BOM.
  const lines = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  function* scan(chunk: Uint8Array | string | undefined): Generator<Row> {
    if (typeof chunk === "string") {
      yield* tokenizer.write(chunk);
      return;
    }
    if (chunk === undefined) {
      const end = decodeCsvUtf8(decoder, undefined, options, false);
      if (end._tag === "err") yield end;
      else yield* tokenizer.write(end.value, true);
      return;
    }
    // Finish the previous partial line with the streaming decoder first.
    let start = 0;
    let batch = true;
    while (start < chunk.length) {
      const last =
        start > 0 && batch ? chunk.subarray(start, start + maxBlockBytes).lastIndexOf(10) : -1;
      const lf = last < 0 ? chunk.indexOf(10, start) : start + last;
      const end = lf === -1 ? chunk.length : lf + 1;
      const text = decodeCsvUtf8(
        last < 0 ? decoder : lines,
        chunk.subarray(start, end),
        options,
        last < 0,
      );
      if (text._tag === "err") {
        if (last >= 0) {
          // Replay by line so earlier rows and syntax failures precede malformed UTF-8.
          batch = false;
          continue;
        }
        yield text;
        return;
      }
      for (const row of tokenizer.write(text.value)) {
        yield row;
        if (row._tag === "err") return;
      }
      start = end;
    }
  }

  return { scan, readFailure: tokenizer.readFailure };
}

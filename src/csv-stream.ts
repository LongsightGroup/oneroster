import * as Stream from "effect/Stream";
import type { CsvParseDiagnostic, CsvParseOptions } from "./csv.js";
import { csvRows } from "./csv-row-stream.js";
import type { Result } from "./result.js";

type Chunks<A> = A | ReadableStream<A> | AsyncIterable<A> | Iterable<A>;

/** A single document supplied as UTF-8 byte chunks or already decoded text chunks. */
export type CsvSource = Chunks<Uint8Array> | Chunks<string>;
type Row = Result<readonly string[], CsvParseDiagnostic>;

/** Read rows including the header. The first input or syntax error ends the stream. */
export function streamCsvRows(
  source: CsvSource,
  options: CsvParseOptions = {},
): AsyncIterable<Row> {
  return Stream.toAsyncIterable(csvRows(source, options));
}

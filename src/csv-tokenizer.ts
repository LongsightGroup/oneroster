import * as Checked from "effect/Result";
import type { CsvParseDiagnostic, CsvParseDiagnosticCode, CsvParseOptions } from "./csv.js";
import { err, ok, type Result } from "./result.js";

type CsvParserState = "field_start" | "unquoted_field" | "quoted_field" | "after_quote";

type CsvDiagnosticInput = {
  readonly code: CsvParseDiagnosticCode;
  readonly message: string;
  readonly fileName: string | undefined;
  readonly rowNumber: number;
  readonly columnNumber: number;
};

/** Decode a byte slice, retaining incomplete UTF-8 sequences until the final flush. */
export function decodeCsvUtf8(
  decoder: TextDecoder,
  bytes: Uint8Array | undefined,
  options: CsvParseOptions,
  stream: boolean,
): Result<string, CsvParseDiagnostic> {
  const decoded = Checked.try({
    try: () => decoder.decode(bytes, { stream }),
    catch: () =>
      csvDiagnostic({
        code: "csv.invalid_utf8",
        message: "CSV file is not valid UTF-8.",
        fileName: options.fileName,
        rowNumber: 1,
        columnNumber: 1,
      }),
  });
  return decoded._tag === "Failure" ? err(decoded.failure) : ok(decoded.success);
}

function endsSpan(ch: string, quoted: boolean) {
  return ch === '"' || ch === "\r" || ch === "\n" || (!quoted && ch === ",");
}

type Row = Result<readonly string[], CsvParseDiagnostic>;

/** One incremental scanner per document. Only the unfinished row survives a chunk boundary. */
export function createCsvTokenizer(options: CsvParseOptions) {
  let row: string[] = [];
  let field = "";
  let state: CsvParserState = "field_start";
  let rowNumber = 1;
  let columnNumber = 1;
  let first = true;
  let pendingCR = false;

  function failure(code: CsvParseDiagnosticCode, message: string) {
    return {
      _tag: "err",
      error: csvDiagnostic({ code, message, fileName: options.fileName, rowNumber, columnNumber }),
    } as const;
  }
  function bareCR() {
    return failure(
      "csv.bare_carriage_return",
      "CSV contains a carriage return that is not followed by a line feed.",
    );
  }
  function finishRow() {
    row.push(field);
    const complete = row;
    row = [];
    field = "";
    state = "field_start";
    rowNumber++;
    columnNumber = 1;
    return ok(complete);
  }

  function* write(text: string, final = false): Generator<Row> {
    const start = first && text.startsWith("\uFEFF") ? 1 : 0;
    if (text.length > 0) first = false;
    // Index by UTF-16 code unit to preserve the existing column numbering.
    for (let i = start; i < text.length; i++) {
      const ch = text.charAt(i);
      if (pendingCR) {
        if (ch !== "\n") {
          yield bareCR();
          return;
        }
        pendingCR = false;
        yield finishRow();
        continue;
      }
      // Copy each contiguous span once. Only escapes and chunk boundaries split a field.
      const quoted = state === "quoted_field";
      if (state !== "after_quote" && !endsSpan(ch, quoted)) {
        const begin = i;
        while (i + 1 < text.length && !endsSpan(text.charAt(i + 1), quoted)) i++;
        field += text.slice(begin, i + 1);
        columnNumber += i + 1 - begin;
        if (!quoted) state = "unquoted_field";
        continue;
      }
      if (state === "quoted_field") {
        if (ch === "\r" || ch === "\n") {
          yield failure(
            "csv.line_break_in_quoted_field",
            "OneRoster CSV fields must not contain embedded line breaks.",
          );
          return;
        }
        state = "after_quote";
      } else if (ch === "\r") {
        pendingCR = true;
        continue;
      } else if (ch === "\n") {
        yield finishRow();
        continue;
      } else if (ch === ",") {
        row.push(field);
        field = "";
        state = "field_start";
      } else if (ch === '"') {
        if (state === "unquoted_field") {
          yield failure("csv.unescaped_quote", "CSV quote appeared inside an unquoted field.");
          return;
        }
        // A second quote after a closing quote escapes it, even across chunks.
        if (state === "after_quote") field += '"';
        state = "quoted_field";
      } else {
        yield failure(
          "csv.unexpected_character_after_quote",
          "CSV field has characters after a closing quote.",
        );
        return;
      }
      columnNumber++;
    }
    if (!final) return;
    if (pendingCR) yield bareCR();
    else if (state === "quoted_field")
      yield failure("csv.unclosed_quote", "CSV quoted field was not closed.");
    else if (state !== "field_start" || row.length > 0) yield finishRow();
  }
  return {
    write,
    readFailure: () => failure("csv.read_failed", "CSV input could not be read.").error,
  };
}

function csvDiagnostic(input: CsvDiagnosticInput): CsvParseDiagnostic {
  const diagnostic: CsvParseDiagnostic = {
    _tag: "CsvParseDiagnostic",
    code: input.code,
    message: input.message,
    rowNumber: input.rowNumber,
    columnNumber: input.columnNumber,
  };

  if (input.fileName === undefined) {
    return diagnostic;
  }

  return { ...diagnostic, fileName: input.fileName };
}

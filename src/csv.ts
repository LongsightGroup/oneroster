import { createCsvTokenizer, decodeCsvUtf8 } from "./csv-tokenizer.js";
import { ok, type Result } from "./result.js";

/** CSV rows parsed from a complete CSV document. */
export type CsvDocument = {
  readonly rows: ReadonlyArray<readonly string[]>;
};

/** Options for parsing OneRoster CSV text. */
export type CsvParseOptions = {
  readonly fileName?: string;
};

/** Stable CSV parser diagnostic code. */
export type CsvParseDiagnosticCode =
  | "csv.read_failed"
  | "csv.invalid_utf8"
  | "csv.unclosed_quote"
  | "csv.unescaped_quote"
  | "csv.unexpected_character_after_quote"
  | "csv.line_break_in_quoted_field"
  | "csv.bare_carriage_return";

/** Expected CSV parse failure with stable location context. */
export type CsvParseDiagnostic = {
  readonly _tag: "CsvParseDiagnostic";
  readonly code: CsvParseDiagnosticCode;
  readonly message: string;
  readonly fileName?: string;
  readonly rowNumber: number;
  readonly columnNumber: number;
};

/** Decode UTF-8 bytes and parse the resulting CSV text. BOM prefixes are tolerated. */
export function parseCsvBytes(
  bytes: Uint8Array,
  options: CsvParseOptions = {},
): Result<CsvDocument, CsvParseDiagnostic> {
  const decoded = decodeCsvUtf8(new TextDecoder("utf-8", { fatal: true }), bytes, options, false);
  return decoded._tag === "err" ? decoded : parseCsv(decoded.value, options);
}

/** Parse CSV text using RFC 4180 quoting rules and OneRoster line-break restrictions. */
export function parseCsv(
  text: string,
  options: CsvParseOptions = {},
): Result<CsvDocument, CsvParseDiagnostic> {
  const rows: Array<readonly string[]> = [];
  const tokenizer = createCsvTokenizer(options);
  for (const row of tokenizer.write(text, true)) {
    if (row._tag === "err") return row;
    rows.push(row.value);
  }
  return ok({ rows });
}

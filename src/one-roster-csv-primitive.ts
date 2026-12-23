import * as Schema from "effect/Schema";

declare const oneRosterGuidSymbol: unique symbol;
declare const oneRosterDateSymbol: unique symbol;
declare const oneRosterDateTimeSymbol: unique symbol;
declare const oneRosterFloatSymbol: unique symbol;
declare const oneRosterYearSymbol: unique symbol;
declare const oneRosterIntegerSymbol: unique symbol;

/** OneRoster GUID value after CSV binding character and length validation. */
export type OneRosterGuid = string & { readonly [oneRosterGuidSymbol]: "OneRosterGuid" };

/** OneRoster Date value in exact YYYY-MM-DD form after validation. */
export type OneRosterDate = string & { readonly [oneRosterDateSymbol]: "OneRosterDate" };

/** OneRoster UTC DateTime value in exact YYYY-MM-DDTHH:MM:SS.sssZ form after validation. */
export type OneRosterDateTime = string & {
  readonly [oneRosterDateTimeSymbol]: "OneRosterDateTime";
};

/** OneRoster Float value after finite base-10 number validation. */
export type OneRosterFloat = number & { readonly [oneRosterFloatSymbol]: "OneRosterFloat" };

/** OneRoster Year value in exact YYYY form after validation. */
export type OneRosterYear = string & { readonly [oneRosterYearSymbol]: "OneRosterYear" };

/** OneRoster Integer value after safe base-10 integer validation. */
export type OneRosterInteger = number & {
  readonly [oneRosterIntegerSymbol]: "OneRosterInteger";
};

const guidPattern = /^[0-9A-Za-z./@_-]{1,255}$/u;
const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/u;
const dateTimePattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})\.(\d{3})Z$/u;
const floatPattern = /^-?(?:(?:\d+\.?\d*)|(?:\.\d+))(?:[eE][+-]?\d+)?$/u;
const integerPattern = /^-?(?:0|[1-9]\d*)$/u;
const yearPattern = /^\d{4}$/u;

// Compile once for all profiles. CSV dates and numbers have stricter lexical rules than REST.
/** Check a decoded OneRoster GUID value. */
export const isGuid = Schema.is(
  Schema.String.pipe(Schema.refine((value): value is OneRosterGuid => guidPattern.test(value))),
);

/** Check a decoded OneRoster Year value. */
export const isYear = Schema.is(
  Schema.String.pipe(Schema.refine((value): value is OneRosterYear => yearPattern.test(value))),
);

/** Check a decoded OneRoster Date value. */
export const isDate = Schema.is(
  Schema.String.pipe(Schema.refine((value): value is OneRosterDate => isValidDateText(value))),
);

/** Check a decoded OneRoster DateTime value. */
export const isDateTime = Schema.is(
  Schema.String.pipe(
    Schema.refine((value): value is OneRosterDateTime => isValidDateTimeText(value)),
  ),
);
const isFloatText = Schema.is(Schema.String.check(Schema.isPattern(floatPattern)));
const isIntegerText = Schema.is(Schema.String.check(Schema.isPattern(integerPattern)));

/** Check a decoded OneRoster Float value. */
export const isFloat = Schema.is(
  Schema.Number.pipe(Schema.refine((value): value is OneRosterFloat => Number.isFinite(value))),
);

/** Check a decoded OneRoster Integer value. */
export const isInteger = Schema.is(
  Schema.Number.pipe(
    Schema.refine((value): value is OneRosterInteger => Number.isSafeInteger(value)),
  ),
);
const isBooleanToken = Schema.is(Schema.Literals(["true", "false"]));

/** Validate the CSV character set and length for a sourced identifier. */
export function parseOneRosterGuid(input: string): OneRosterGuid | undefined {
  return isGuid(input) ? input : undefined;
}

/** Validate an exact YYYY-MM-DD calendar date. */
export function parseOneRosterDate(input: string): OneRosterDate | undefined {
  return isDate(input) ? input : undefined;
}

/** Validate a UTC timestamp with exactly three fractional digits. */
export function parseOneRosterDateTime(input: string): OneRosterDateTime | undefined {
  return isDateTime(input) ? input : undefined;
}

/** Parse a finite decimal, including CSV exponent notation. */
export function parseOneRosterFloat(input: string): OneRosterFloat | undefined {
  if (!isFloatText(input)) return undefined;
  const value = Number(input);
  return isFloat(value) ? value : undefined;
}

/** Validate a four-digit year. */
export function parseOneRosterYear(input: string): OneRosterYear | undefined {
  return isYear(input) ? input : undefined;
}

/** Parse a safe base-10 integer without leading zeros. */
export function parseOneRosterInteger(input: string): OneRosterInteger | undefined {
  if (!isIntegerText(input)) return undefined;
  const value = Number(input);
  return isInteger(value) ? value : undefined;
}

/** Parse the case-sensitive CSV boolean vocabulary. */
export function parseOneRosterBooleanToken(input: string): boolean | undefined {
  return isBooleanToken(input) ? input === "true" : undefined;
}

function isValidDateTimeText(input: string): boolean {
  const match = dateTimePattern.exec(input);
  return (
    match !== null &&
    isValidDateParts(Number(match[1]), Number(match[2]), Number(match[3])) &&
    Number(match[4]) <= 23 &&
    Number(match[5]) <= 59 &&
    Number(match[6]) <= 59
  );
}

function isValidDateText(input: string): boolean {
  const match = datePattern.exec(input);
  return match !== null && isValidDateParts(Number(match[1]), Number(match[2]), Number(match[3]));
}

function isValidDateParts(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) {
    return false;
  }

  return day <= daysInMonth(year, month);
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    return isLeapYear(year) ? 29 : 28;
  }

  if (month === 4 || month === 6 || month === 9 || month === 11) {
    return 30;
  }

  return 31;
}

function isLeapYear(year: number): boolean {
  if (year % 400 === 0) {
    return true;
  }

  if (year % 100 === 0) {
    return false;
  }

  return year % 4 === 0;
}

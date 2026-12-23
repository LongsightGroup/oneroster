import type { OneRosterExtensionVocabularyToken } from "./one-roster-csv-record-types.js";
import * as Schema from "effect/Schema";
import { cell, CellIssue } from "./one-roster-csv-record-cell-access.js";
import {
  type OneRosterGuid,
  isGuid,
  isDate,
  isFloat,
  isYear,
  isInteger,
  parseOneRosterBooleanToken,
  parseOneRosterDate,
  parseOneRosterFloat,
  parseOneRosterGuid,
  parseOneRosterInteger,
  parseOneRosterYear,
} from "./one-roster-csv-primitive.js";
import { formatVocabularyExpected } from "./one-roster-csv-record-schema.js";
import {
  type CsvVocabulary,
  isBracedPair,
  isExtensionVocabularyToken,
} from "./one-roster-csv-vocabulary.js";

const missing = new CellIssue({
  code: "row.missing_required_value",
  message: "OneRoster required fields must not be blank.",
  expected: "non-empty value",
  actual: "empty",
});

function scalar<A>(
  target: Schema.Codec<A, A>,
  parse: (text: string) => A | undefined,
  invalid: CellIssue,
) {
  const read = (text: string) => parse(text) ?? invalid;
  return {
    required: cell(target, (text) => (text === "" ? missing : read(text))),
    optional: cell(Schema.UndefinedOr(target), (text) => (text === "" ? undefined : read(text))),
  };
}

/** Preserve text verbatim and normalize optional blanks to undefined. */
export const textCell = {
  required: cell(Schema.NonEmptyString, (text) => (text === "" ? missing : text)),
  optional: cell(Schema.UndefinedOr(Schema.String), (text) => (text === "" ? undefined : text)),
};

/** Decode a OneRoster GUID cell. */
export const guidCell = scalar(
  Schema.declare(isGuid),
  parseOneRosterGuid,
  new CellIssue({
    code: "row.invalid_guid",
    message: "OneRoster GUID values must be 1-255 permitted characters.",
    expected: "1-255 characters from 0-9 A-Z a-z . - _ / @",
    actual: "invalid value",
  }),
);

/** Decode a OneRoster date cell. */
export const dateCell = scalar(
  Schema.declare(isDate),
  parseOneRosterDate,
  new CellIssue({
    code: "row.invalid_date",
    message: "OneRoster Date values must match YYYY-MM-DD.",
    expected: "YYYY-MM-DD",
    actual: "invalid value",
  }),
);

/** Decode a OneRoster year cell. */
export const yearCell = scalar(
  Schema.declare(isYear),
  parseOneRosterYear,
  new CellIssue({
    code: "row.invalid_year",
    message: "OneRoster Year values must match YYYY.",
    expected: "YYYY",
    actual: "invalid value",
  }),
);

/** Decode a OneRoster boolean cell. */
export const booleanCell = scalar(
  Schema.Boolean,
  parseOneRosterBooleanToken,
  new CellIssue({
    code: "row.invalid_boolean",
    message: 'OneRoster true/false enumeration values must be "true" or "false".',
    expected: "true|false",
    actual: "invalid value",
  }),
);

/** Decode a OneRoster integer cell. */
export const integerCell = scalar(
  Schema.declare(isInteger),
  parseOneRosterInteger,
  new CellIssue({
    code: "row.invalid_integer",
    message: "OneRoster Integer values must be safe base-10 integers.",
    expected: "base-10 integer",
    actual: "invalid value",
  }),
);

/** Decode a OneRoster float cell. */
export const floatCell = scalar(
  Schema.declare(isFloat),
  parseOneRosterFloat,
  new CellIssue({
    code: "row.invalid_float",
    message: "OneRoster Float values must be finite base-10 numbers.",
    expected: "finite base-10 number",
    actual: "invalid value",
  }),
);

/** Restrict a scalar to the supplied closed vocabulary. */
export function vocabularyCell<T extends string>(vocabulary: CsvVocabulary<T>) {
  return scalar(
    Schema.Literals(vocabulary.values),
    (text) => (vocabulary.is(text) ? text : undefined),
    enumIssue(vocabulary, false),
  );
}

/** Permit extension tokens only where the CSV binding allows them. */
export function extensibleCell<T extends string>(vocabulary: CsvVocabulary<T>) {
  return scalar(
    extensibleValue(vocabulary),
    (text) => (vocabulary.is(text) || isExtensionVocabularyToken(text) ? text : undefined),
    enumIssue(vocabulary, true),
  );
}

function extensibleValue<T extends string>(vocabulary: CsvVocabulary<T>) {
  return Schema.declare(
    (text): text is T | OneRosterExtensionVocabularyToken =>
      typeof text === "string" && (vocabulary.is(text) || isExtensionVocabularyToken(text)),
  );
}

function enumIssue(vocabulary: CsvVocabulary<string>, extensions: boolean) {
  return new CellIssue({
    code: "row.invalid_enum",
    message: "OneRoster vocabulary value is not permitted for this field.",
    expected: formatVocabularyExpected(vocabulary.values, extensions),
    actual: "invalid value",
  });
}

const emptyItem = new CellIssue({
  code: "row.invalid_list",
  message: "OneRoster list fields must not contain empty list items.",
  expected: "comma-delimited non-empty items",
  actual: "empty list item",
});

function list<A extends string>(
  itemSchema: Schema.Codec<A, A>,
  parse: (items: string[]) => readonly A[] | CellIssue,
) {
  // OneRoster lists have no escape syntax for commas inside individual items.
  const target = Schema.Array(itemSchema).check(
    Schema.makeFilter((items) => items.every((item) => item !== "" && !item.includes(","))),
  );
  const format = (values: readonly A[]) => values.join(",");
  function read(text: string) {
    const items = text.split(",");
    return items.includes("") ? emptyItem : parse(items);
  }
  return {
    required: cell(
      target.check(Schema.isNonEmpty()),
      (text) => (text === "" ? missing : read(text)),
      format,
    ),
    optional: cell(target, (text) => (text === "" ? [] : read(text)), format),
  };
}

/** Split lists in source order, rejecting empty items. */
export const stringList = list(Schema.String, (items) => items);

/** Validate each referenced ID, reporting a diagnostic per invalid item. */
export const guidList = list<OneRosterGuid>(Schema.declare(isGuid), (items) => {
  if (items.every(isGuid)) return items;
  return new CellIssue(
    {
      code: "row.invalid_guid",
      message: "OneRoster GUID list items must be 1-255 permitted characters.",
      expected: "comma-delimited GUID values",
      actual: "invalid list item",
    },
    items.length - items.filter(isGuid).length,
  );
});

/** Check the typed identifier syntax for userIds. */
export const userIdsCell = list(Schema.String.check(Schema.makeFilter(isBracedPair)), (items) =>
  items.every(isBracedPair)
    ? items
    : new CellIssue({
        code: "row.invalid_list",
        message: "OneRoster userIds items must use the {type:id} form.",
        expected: "comma-delimited {type:id} items",
        actual: "invalid list item",
      }),
).optional;

/** Decode an extensible vocabulary list with a diagnostic per invalid item. */
export function extensibleList<T extends string>(vocabulary: CsvVocabulary<T>) {
  return list(extensibleValue(vocabulary), (items) => {
    const valid = items.filter((item) => vocabulary.is(item) || isExtensionVocabularyToken(item));
    return valid.length === items.length
      ? valid
      : new CellIssue(
          {
            code: "row.invalid_enum",
            message: "OneRoster vocabulary list item is not permitted for this field.",
            expected: formatVocabularyExpected(vocabulary.values, true),
            actual: "invalid list item",
          },
          items.length - valid.length,
        );
  });
}

import * as Schema from "effect/Schema";
import type { Result } from "../../result.js";
import type { OneRosterV1p1EntityBase } from "./entity.js";
import type { OneRosterV1p1Reference } from "./references.js";
import type {
  OneRosterV1p1Date,
  OneRosterV1p1DateTime,
  OneRosterV1p1ExtensionToken,
  Diagnostics,
} from "./primitive.js";
import {
  parser,
  entityFields,
  token,
  date,
  instant,
  finiteNumber,
  reference,
} from "./entity-schema.js";

/** A Gradebook category. */
export interface OneRosterV1p1Category extends OneRosterV1p1EntityBase {
  readonly title: string;
}

/** A Gradebook line item. */
export interface OneRosterV1p1LineItem extends OneRosterV1p1EntityBase {
  readonly title: string;
  readonly description?: string;
  readonly assignDate: OneRosterV1p1DateTime;
  readonly dueDate: OneRosterV1p1DateTime;
  readonly class: OneRosterV1p1Reference<"class">;
  readonly category: OneRosterV1p1Reference<"category">;
  readonly gradingPeriod: OneRosterV1p1Reference<"academicSession">;
  readonly resultValueMin: number;
  readonly resultValueMax: number;
}

/** OneRoster v1.1 result status. */
export type OneRosterV1p1ScoreStatus =
  | "exempt"
  | "fully graded"
  | "not submitted"
  | "partially graded"
  | "submitted"
  | OneRosterV1p1ExtensionToken;

/** A Gradebook result. */
export interface OneRosterV1p1Result extends OneRosterV1p1EntityBase {
  readonly lineItem: OneRosterV1p1Reference<"lineItem">;
  readonly student: OneRosterV1p1Reference<"user">;
  readonly scoreStatus: OneRosterV1p1ScoreStatus;
  readonly score: number;
  readonly scoreDate: OneRosterV1p1Date;
  readonly comment?: string;
}

const decodeCategory = parser(Schema.Struct({ ...entityFields, title: Schema.NonEmptyString }));

/** Parse a Category. */
export function parseOneRosterV1p1Category(
  input: unknown,
  path = "$",
): Result<OneRosterV1p1Category, Diagnostics> {
  return decodeCategory(input, path);
}

const decodeLineItem = parser(
  Schema.Struct({
    ...entityFields,
    title: Schema.NonEmptyString,
    description: Schema.optionalKey(Schema.NonEmptyString),
    assignDate: instant,
    dueDate: instant,
    class: reference("class"),
    category: reference("category"),
    gradingPeriod: reference("academicSession"),
    resultValueMin: finiteNumber,
    resultValueMax: finiteNumber,
  }),
);

/** Parse a LineItem. */
export function parseOneRosterV1p1LineItem(
  input: unknown,
  path = "$",
): Result<OneRosterV1p1LineItem, Diagnostics> {
  return decodeLineItem(input, path);
}

const decodeResult = parser(
  Schema.Struct({
    ...entityFields,
    lineItem: reference("lineItem"),
    student: reference("user"),
    scoreStatus: token("exempt", "fully graded", "not submitted", "partially graded", "submitted"),
    score: finiteNumber,
    scoreDate: date,
    comment: Schema.optionalKey(Schema.NonEmptyString),
  }),
);

/** Parse a Result. */
export function parseOneRosterV1p1Result(
  input: unknown,
  path = "$",
): Result<OneRosterV1p1Result, Diagnostics> {
  return decodeResult(input, path);
}

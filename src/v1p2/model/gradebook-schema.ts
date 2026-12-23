import * as Schema from "effect/Schema";
import { err, ok } from "../../result.js";
import { booleanToken, extensibleToken, field, finiteNumber } from "./entity-schema.js";
import { createOneRosterV1p2PayloadDiagnostic } from "./json-value.js";
import { parseOneRosterV1p2StringAt } from "./primitive.js";

import {
  isLearningObjectiveSource,
  type OneRosterV1p2LearningObjectiveSource,
} from "./gradebook-parsing.js";

/** Build the objective fields with the owning profile's source type and diagnostic. */
export function objectiveSchemas<T extends string>(
  accepts: (value: string) => value is T,
  message: string,
) {
  const source = field<T>((input, path) => {
    const parsed = parseOneRosterV1p2StringAt(input, path);
    if (parsed._tag === "err") return parsed;
    return accepts(parsed.value)
      ? ok(parsed.value)
      : err([createOneRosterV1p2PayloadDiagnostic("payload.invalid_value", path, message)]);
  });
  const objectiveResult = Schema.Struct({
    learningObjectiveId: Schema.NonEmptyString,
    score: Schema.optionalKey(finiteNumber),
    textScore: Schema.optionalKey(Schema.NonEmptyString),
  });
  return {
    identifiers: Schema.Struct({
      source,
      learningObjectiveIds: Schema.Array(Schema.NonEmptyString).check(Schema.isNonEmpty()),
    }),
    scores: Schema.Struct({
      source,
      learningObjectiveResults: Schema.Array(objectiveResult).check(Schema.isNonEmpty()),
    }),
  };
}

/** Gradebook learning-objective fields for line items and results. */
export const gradebookObjectives = objectiveSchemas(
  (value): value is OneRosterV1p2LearningObjectiveSource => isLearningObjectiveSource(value),
  "The learning-objective source is not valid.",
);

/** Score status shared by the two result bindings. */
export const scoreStatus = extensibleToken(
  "exempt",
  "fully graded",
  "not submitted",
  "partially graded",
  "submitted",
);

/** Optional lexical boolean flags shared by the two result bindings. */
export const resultFlags = {
  inProgress: Schema.optionalKey(booleanToken),
  incomplete: Schema.optionalKey(booleanToken),
  late: Schema.optionalKey(booleanToken),
  missing: Schema.optionalKey(booleanToken),
};

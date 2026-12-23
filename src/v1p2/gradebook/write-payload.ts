import { payloadArray } from "../../rest/payload-schema.js";
import * as Schema from "effect/Schema";
import { field, payloadParser } from "../model/entity-schema.js";
import { ok, type Result } from "../../result.js";
import type { OneRosterV1p2PayloadDiagnostic } from "../model/json-value.js";
import {
  parseOneRosterV1p2LineItem,
  parseOneRosterV1p2Result,
  type OneRosterV1p2Category,
  type OneRosterV1p2LineItem,
  type OneRosterV1p2Result,
  type OneRosterV1p2ScoreScale,
} from "../model/gradebook.js";
import {
  parseOneRosterV1p2CategorySingleton,
  parseOneRosterV1p2LineItemSingleton,
  parseOneRosterV1p2ResultSingleton,
  parseOneRosterV1p2ScoreScaleSingleton,
  type OneRosterV1p2CollectionPayload,
  type OneRosterV1p2SingletonPayload,
} from "../rest/payload.js";

type Diagnostics = ReadonlyArray<OneRosterV1p2PayloadDiagnostic>;

/** Build a validated category singleton write envelope without mutating the input. */
export function createOneRosterV1p2CategoryWritePayload(
  input: unknown,
): Result<OneRosterV1p2SingletonPayload<OneRosterV1p2Category, "category">, Diagnostics> {
  return parseOneRosterV1p2CategorySingleton({ category: input }, "$");
}

/** Build a validated line-item singleton write envelope without mutating the input. */
export function createOneRosterV1p2LineItemWritePayload(
  input: unknown,
): Result<OneRosterV1p2SingletonPayload<OneRosterV1p2LineItem, "lineItem">, Diagnostics> {
  return parseOneRosterV1p2LineItemSingleton({ lineItem: input }, "$");
}

/** Build a validated result singleton write envelope without mutating the input. */
export function createOneRosterV1p2ResultWritePayload(
  input: unknown,
): Result<OneRosterV1p2SingletonPayload<OneRosterV1p2Result, "result">, Diagnostics> {
  return parseOneRosterV1p2ResultSingleton({ result: input }, "$");
}

/** Build a validated score-scale singleton write envelope without mutating the input. */
export function createOneRosterV1p2ScoreScaleWritePayload(
  input: unknown,
): Result<OneRosterV1p2SingletonPayload<OneRosterV1p2ScoreScale, "scoreScale">, Diagnostics> {
  return parseOneRosterV1p2ScoreScaleSingleton({ scoreScale: input }, "$");
}

/** Build a non-empty validated line-item collection write envelope. */
export function createOneRosterV1p2LineItemCollectionWritePayload(
  input: unknown,
): Result<OneRosterV1p2CollectionPayload<OneRosterV1p2LineItem, "lineItems">, Diagnostics> {
  const result = decodeLineItems(input, "$");
  return result._tag === "err" ? result : ok({ lineItems: result.value });
}

/** Build a non-empty validated result collection write envelope. */
export function createOneRosterV1p2ResultCollectionWritePayload(
  input: unknown,
): Result<OneRosterV1p2CollectionPayload<OneRosterV1p2Result, "results">, Diagnostics> {
  const result = decodeResults(input, "$");
  return result._tag === "err" ? result : ok({ results: result.value });
}

const decodeLineItems = payloadParser(
  payloadArray(field(parseOneRosterV1p2LineItem), "Expected a non-empty collection array.").check(
    Schema.isNonEmpty({ message: "A Gradebook write collection cannot be empty." }),
  ),
);
const decodeResults = payloadParser(
  payloadArray(field(parseOneRosterV1p2Result), "Expected a non-empty collection array.").check(
    Schema.isNonEmpty({ message: "A Gradebook write collection cannot be empty." }),
  ),
);

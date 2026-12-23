import * as Schema from "effect/Schema";

/** Dotted field paths shared by filtering, projection and sorting. */
export const fieldPath = Schema.String.check(
  Schema.isPattern(/^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*$/),
);

/** Pagination links and traversal bounds must stay within safe integer range. */
export const isPositiveBound = Schema.is(Schema.Int.check(Schema.isGreaterThan(0)));
/** Offsets and total counts can also be zero. */
export const isNonNegativeBound = Schema.is(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)));

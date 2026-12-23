import { payloadArray } from "../../rest/payload-schema.js";
import * as Schema from "effect/Schema";
import { err, ok } from "../../result.js";
import { parser, field } from "../model/entity-schema.js";
import { diagnostic, type OneRosterV1p1PayloadParser } from "../model/primitive.js";

function envelope<A>(property: string, schema: Schema.Decoder<A>): OneRosterV1p1PayloadParser<A> {
  const decode = parser(Schema.Struct({ [property]: schema }));
  return (input, path) => {
    const result = decode(input, path);
    if (result._tag === "err") return result;
    const value = result.value[property];
    if (value === undefined)
      return err([
        diagnostic(
          "payload.missing_property",
          `${path}.${property}`,
          "A required property is missing.",
        ),
      ]);
    return ok(value);
  };
}

/** Parse a 1.1 collection and return its items. */
export function createOneRosterV1p1CollectionParser<TEntity>(
  property: string,
  parse: OneRosterV1p1PayloadParser<TEntity>,
): OneRosterV1p1PayloadParser<ReadonlyArray<TEntity>> {
  return envelope(
    property,
    payloadArray(field(parse), "Expected a collection array.", "payload.invalid_value"),
  );
}

/** Parse a 1.1 singleton and return its entity. */
export function createOneRosterV1p1SingletonParser<TEntity>(
  property: string,
  parse: OneRosterV1p1PayloadParser<TEntity>,
): OneRosterV1p1PayloadParser<TEntity> {
  return envelope(property, field(parse));
}

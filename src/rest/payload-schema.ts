import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as SchemaIssue from "effect/SchemaIssue";
import { decodeUnknownResult } from "effect/SchemaParser";
import { err, ok, type Result } from "../result.js";

/** Attach binding-specific diagnostics to the array itself, before any cardinality checks. */
export function payloadArray<S extends Schema.Top>(
  item: S,
  message: string,
  code: "payload.invalid_type" | "payload.invalid_value" = "payload.invalid_type",
) {
  return Schema.Array(item).annotate({ message, payloadCode: code });
}

/** Compile payload schemas with the binding's extension policy and safe diagnostic format. */
export function createPayloadSchema<D extends { readonly path: string }>(
  onExcessProperty: "error" | "ignore",
  propertyPath: (path: string, key: string) => string,
  diagnostic: (
    code: "payload.invalid_value" | "payload.invalid_type" | "payload.missing_property",
    path: string,
    message: string,
  ) => D,
  unexpected: (path: string) => D,
) {
  type Diagnostics = ReadonlyArray<D>;
  type Parser<A> = (input: unknown, path: string) => Result<A, Diagnostics>;

  class FieldIssue extends SchemaIssue.InvalidValue {
    readonly diagnostics: Diagnostics;
    constructor(diagnostics: Diagnostics) {
      super();
      this.diagnostics = diagnostics;
    }
  }

  function field<A>(parse: Parser<A>) {
    return Schema.declareConstructor<A>()([], () => (input) => {
      const result = parse(input, "");
      return result._tag === "ok"
        ? Effect.succeed(result.value)
        : Effect.fail(new FieldIssue(result.error));
    });
  }

  function parser<S extends Schema.ConstraintDecoder<unknown>>(schema: S): Parser<S["Type"]> {
    const decode = decodeUnknownResult(schema, { onExcessProperty, errors: "first" });
    return (input, path) => {
      const result = decode(input);
      return result._tag === "Success"
        ? ok(result.success)
        : err(issueDiagnostics(result.failure, path));
    };
  }

  function issueDiagnostics(issue: SchemaIssue.Issue, path: string): Diagnostics {
    if (issue instanceof FieldIssue) {
      return issue.diagnostics.map((item) => ({
        ...item,
        path: item.path.startsWith("$") ? item.path : path + item.path,
      }));
    }
    switch (issue._tag) {
      case "Pointer": {
        let nested = path;
        for (const key of issue.path)
          nested =
            typeof key === "number" ? `${nested}[${key}]` : propertyPath(nested, String(key));
        return issueDiagnostics(issue.issue, nested);
      }
      case "Composite": {
        const first = issue.issues[0];
        if (first._tag !== "Filter") return issueDiagnostics(first, path);
        const message = first.filter.annotations?.["message"];
        return [
          diagnostic(
            "payload.invalid_value",
            path,
            typeof message === "string"
              ? message
              : issue.ast._tag === "Arrays"
                ? "The array has too few items."
                : "Expected a non-empty string.",
          ),
        ];
      }
      case "UnexpectedKey":
        return [unexpected(path)];
      case "MissingKey":
        return [diagnostic("payload.missing_property", path, "A required property is missing.")];
      case "InvalidType":
        if (issue.ast._tag === "Arrays") {
          const annotations = issue.ast.annotations;
          const message = annotations?.["message"];
          return [
            diagnostic(
              annotations?.["payloadCode"] === "payload.invalid_value"
                ? "payload.invalid_value"
                : "payload.invalid_type",
              path,
              typeof message === "string" ? message : "Expected an array.",
            ),
          ];
        }
        return [
          diagnostic(
            "payload.invalid_type",
            path,
            issue.ast._tag === "String" ? "Expected a string." : "Expected a JSON object.",
          ),
        ];
      default:
        return [diagnostic("payload.invalid_value", path, "Invalid OneRoster property.")];
    }
  }
  return { field, parser };
}

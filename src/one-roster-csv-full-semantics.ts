import * as Effect from "effect/Effect";
import {
  packageDiagnostic,
  type OneRosterCsvPackageDiagnostic,
} from "./one-roster-csv-package-diagnostic.js";
import {
  buildOneRosterCsvFullSemanticContext,
  type OneRosterCsvFullSemanticValidationInput,
} from "./one-roster-csv-full-semantic-context.js";
import { gradebookSemanticRules } from "./one-roster-csv-full-semantic-gradebook.js";
import { resourcesSemanticRules } from "./one-roster-csv-full-semantic-resources.js";
import { rosteringSemanticRules } from "./one-roster-csv-full-semantic-rostering.js";

/** Semantic checks shared by complete and streamed packages. */
export const semanticRules = [
  ...rosteringSemanticRules,
  ...gradebookSemanticRules,
  ...resourcesSemanticRules,
];

/** Accumulate every rule failure in profile, rule and row order. */
export function validateOneRosterCsvFullSemanticRules(
  input: OneRosterCsvFullSemanticValidationInput,
): Effect.Effect<void, readonly OneRosterCsvPackageDiagnostic[]> {
  return Effect.suspend(() => {
    const context = buildOneRosterCsvFullSemanticContext(input);
    // Keep row iteration local to each rule, even for very large tables.
    return Effect.validate(
      semanticRules,
      (rule) => {
        const diagnostics = Array.from(rule.validate(context), packageDiagnostic);
        return diagnostics.length === 0 ? Effect.void : Effect.fail(diagnostics);
      },
      { discard: true },
    ).pipe(Effect.mapError((groups) => groups.flat()));
  });
}

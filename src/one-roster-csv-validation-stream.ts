import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import { createEnrollmentIndexes } from "./one-roster-csv-enrollment-indexes.js";
import { oneRosterCsvDataFileNames, type OneRosterCsvDataFileName } from "./one-roster-csv-file.js";
import {
  buildOneRosterCsvFullSemanticContext,
  createRoleIndexes,
  type OneRosterCsvFullSemanticContext,
} from "./one-roster-csv-full-semantic-context.js";
import { semanticRules } from "./one-roster-csv-full-semantics.js";
import type {
  OneRosterCsvFullZipValidationOptions,
  OneRosterCsvFullValidationState,
} from "./one-roster-csv-full-validation.js";
import { GRADEBOOK_REFERENCE_RULES } from "./one-roster-csv-gradebook-references.js";
import { openGradebookTables } from "./one-roster-csv-gradebook-tables.js";
import type { OneRosterManifest } from "./one-roster-csv-manifest.js";
import {
  packageDiagnostic,
  type OneRosterCsvPackageDiagnostic,
} from "./one-roster-csv-package-diagnostic.js";
import { packageRows, type PackageRowEvent } from "./one-roster-csv-package-stream.js";
import { missingManifestDiagnostic } from "./one-roster-csv-read.js";
import type {
  OneRosterCsvReferenceRule,
  PendingReference,
} from "./one-roster-csv-record-reference-validation.js";
import { RESOURCES_REFERENCE_RULES } from "./one-roster-csv-resources-references.js";
import { openResourcesTables } from "./one-roster-csv-resources-tables.js";
import { ROSTERING_REFERENCE_RULES } from "./one-roster-csv-rostering-references.js";
import { openRosteringTables } from "./one-roster-csv-rostering-tables.js";
import type {
  OneRosterCsvTable,
  OneRosterCsvTableRow,
  CsvTableHeader,
} from "./one-roster-csv-table.js";
import type { ZipSource } from "./zip-stream.js";

type Diagnostic = OneRosterCsvPackageDiagnostic;
type Name = OneRosterCsvDataFileName;
type Context = OneRosterCsvFullSemanticContext & {
  readonly ids: ReturnType<typeof openRosteringTables>["ids"];
};

function references<T>(
  rules: readonly OneRosterCsvReferenceRule<T>[],
  select: (context: Context) => T,
) {
  return rules.map((rule) => ({
    files: rule.files,
    wholeTable: false,
    prepare: (context: Context, diagnostics: Diagnostic[], pending?: PendingReference[]) =>
      rule.prepare(select(context), diagnostics, context.ids(rule.files[1]), pending),
    resolve: (context: Context, refs: PendingReference[]) =>
      rule.resolve(select(context), refs, context.ids(rule.files[1])),
  }));
}

const rosterChecks = references(ROSTERING_REFERENCE_RULES, (ctx) => ({
  packageValue: ctx.packageValue.rosteringPackage,
  indexes: ctx.rosteringIndexes,
  referenceMode: ctx.referenceMode,
  isTargetFilePresent: ctx.isManifestFilePresent,
}));
const gradebookChecks = references(GRADEBOOK_REFERENCE_RULES, (ctx) => ({
  packageValue: ctx.packageValue.gradebookPackage,
  indexes: ctx.gradebookIndexes,
  rosteringIndexes: ctx.rosteringIndexes,
  referenceMode: ctx.referenceMode,
  isTargetFilePresent: ctx.isManifestFilePresent,
}));
const resourceChecks = references(RESOURCES_REFERENCE_RULES, (ctx) => ({
  packageValue: ctx.packageValue.resourcesPackage,
  indexes: ctx.resourcesIndexes,
  rosteringIndexes: ctx.rosteringIndexes,
  referenceMode: ctx.referenceMode,
  isTargetFilePresent: ctx.isManifestFilePresent,
}));
const semanticChecks = semanticRules.map((rule) => ({
  files: rule.files,
  wholeTable: rule.wholeTable,
  *run(context: Context) {
    for (const diagnostic of rule.validate(context)) yield packageDiagnostic(diagnostic);
  },
}));
const checks = [...rosterChecks, ...gradebookChecks, ...resourceChecks, ...semanticChecks];

function session(
  manifest: OneRosterManifest,
  options: OneRosterCsvFullZipValidationOptions,
  retain: boolean,
) {
  const roster = openRosteringTables();
  const grades = openGradebookTables();
  const resources = openResourcesTables();
  const profiles = [roster, grades, resources];
  const raw = new Map<Name, OneRosterCsvTable>();
  const loaded = new Set<Name>();
  const invalid = new Set<Name>();
  const pending = new Set(
    checks.filter((check) => manifest.fileModes[check.files[0]] !== "absent"),
  );
  const schema = new Map<Name, Diagnostic[]>();
  const duplicates = new Map<Name, Diagnostic[]>();
  const failures = new Map<(typeof checks)[number], Diagnostic[]>();
  let enrollments = createEnrollmentIndexes();
  let roles = createRoleIndexes();

  function snapshot(current?: Name) {
    const tables = oneRosterCsvDataFileNames
      .map((name) => raw.get(name))
      .filter((table) => table !== undefined);
    const rosteringPackage = {
      manifest,
      rawPackage: { manifest, tables },
      ...roster.records(current),
    };
    const packageValue = {
      rosteringPackage,
      gradebookPackage: { rosteringPackage, ...grades.records(current) },
      resourcesPackage: { rosteringPackage, ...resources.records(current) },
    };
    const context = buildOneRosterCsvFullSemanticContext(
      {
        packageValue,
        rosteringIndexes: roster.indexes(),
        gradebookIndexes: grades.indexes(),
        resourcesIndexes: resources.indexes(),
        enrollmentIndexes: enrollments.indexes,
        referenceMode: options.referenceMode ?? "bulkOnly",
      },
      roles.indexes,
    );
    return {
      ...context,
      ids: (name: Name) => roster.ids(name) ?? grades.ids(name) ?? resources.ids(name),
    };
  }

  type Check = (typeof checks)[number];
  const deferred = new Map<Check, PendingReference[]>();
  // Forward checks retain their source locations, so only the target table is still needed.
  function requiredFiles(check: Check) {
    return deferred.has(check) ? check.files.slice(1) : check.files;
  }
  function ready(file: Name) {
    return loaded.has(file) || manifest.fileModes[file] === "absent";
  }
  function* finishCheck(check: Check, context: Context) {
    const refs = deferred.get(check);
    deferred.delete(check);
    const issues = "resolve" in check ? check.resolve(context, refs ?? []) : check.run(context);
    for (const issue of issues) {
      if (!retain) yield issue;
      else {
        const errors = failures.get(check) ?? [];
        errors.push(issue);
        failures.set(check, errors);
      }
    }
  }

  function begin(table: CsvTableHeader) {
    const name = table.fileName;
    const errors: Diagnostic[] = [];
    const repeated: Diagnostic[] = [];
    const rawRows: OneRosterCsvTableRow[] = [];
    if (retain) {
      raw.set(name, { ...table, rows: rawRows });
      schema.set(name, errors);
      duplicates.set(name, repeated);
    }
    // A reference into the current file may still point to a later row.
    const live = [...pending].filter(
      (check) => check.files[0] === name && !check.wholeTable && check.files.slice(1).every(ready),
    );
    for (const check of live) pending.delete(check);
    const later = [...pending].filter((check) => check.files[0] === name);
    const keepRows = retain || later.some((check) => !("prepare" in check) && !check.wholeTable);
    // Direct references only need membership. Keep typed targets for semantic lookups.
    const keepIndex =
      retain ||
      [...pending].some((check) => !("prepare" in check) && check.files.slice(1).includes(name));
    const profile = profiles.find((item) => item.names.includes(name));
    const decode = profile?.begin(table, keepRows, keepIndex, errors);
    if (errors.length) invalid.add(name);
    // The profile exposes a one-element array updated in place by each successful decode.
    const context = snapshot(name);
    // Direct references run before semantic rules. Reuse each rule's diagnostic buffer
    // for canonical collection or a single row buffer for the diagnostics iterator.
    const rowChecks: Array<() => void> = [];
    for (const check of [...live, ...later]) {
      const wait = pending.has(check);
      if (wait && !("prepare" in check)) continue;
      const output: Diagnostic[] = retain ? [] : errors;
      if (retain) failures.set(check, output);
      if ("prepare" in check) {
        const refs: PendingReference[] | undefined = wait ? [] : undefined;
        if (refs) deferred.set(check, refs);
        rowChecks.push(check.prepare(context, output, refs));
      } else {
        rowChecks.push(() => {
          for (const issue of check.run(context)) output.push(issue);
        });
      }
    }
    function row(input: OneRosterCsvTableRow) {
      if (retain) rawRows.push(input);
      if (!decode) return;
      const parsed = decode(input, errors, retain ? repeated : errors);
      if (!parsed) {
        invalid.add(name);
        return;
      }
      if (name === "enrollments.csv") {
        const enrollment = context.packageValue.rosteringPackage.enrollments[0];
        if (enrollment) enrollments.add(enrollment);
      }
      if (name === "roles.csv") {
        const role = context.packageValue.rosteringPackage.roles[0];
        if (role) roles.add(role);
      }
      for (const validate of rowChecks) validate();
    }
    return {
      row,
      rowErrors: decode && !retain ? errors : undefined,
      headerErrors: decode ? [] : errors,
    };
  }
  let active: ReturnType<typeof begin> | undefined;
  function* accept(event: Exclude<PackageRowEvent, { _tag: "manifest" }>) {
    if (event._tag === "issue") {
      yield event.diagnostic;
      return;
    }
    if (event._tag === "header") {
      active = begin(event.table);
      return;
    }
    if (event._tag === "row") {
      if (!active) return;
      active.row(event.row);
      if (active.rowErrors?.length) {
        yield* active.rowErrors;
        active.rowErrors.length = 0;
      }
      return;
    }
    if (!retain && event.valid && active) yield* active.headerErrors;
    active = undefined;
    const name = event.name;
    loaded.add(name);
    if (!event.valid) invalid.add(name);
    const context = snapshot();
    for (const check of pending) {
      if (check.files.some((file) => invalid.has(file))) {
        pending.delete(check);
        deferred.delete(check);
        continue;
      }
      if (!requiredFiles(check).every(ready)) continue;
      pending.delete(check);
      yield* finishCheck(check, context);
    }
    if (!retain) {
      // A completed table can be dropped once no unexecuted rule needs it.
      const needed = new Set([...pending].flatMap(requiredFiles));
      for (const file of loaded) {
        if (needed.has(file)) continue;
        for (const profile of profiles) profile.release(file);
        if (file === "roles.csv") roles = createRoleIndexes();
        if (file === "enrollments.csv") enrollments = createEnrollmentIndexes();
        loaded.delete(file);
      }
    }
  }

  const ordered = (group: typeof checks) => group.flatMap((check) => failures.get(check) ?? []);
  const groupErrors = (names: readonly Name[], group: typeof checks) => [
    ...names.flatMap((name) => duplicates.get(name) ?? []),
    ...ordered(group),
  ];

  function finish() {
    const parseErrors = profiles.flatMap((profile) =>
      profile.names.flatMap((name) => schema.get(name) ?? []),
    );
    if (parseErrors.length) return Effect.fail(parseErrors);
    const diagnostics = [
      ...groupErrors(roster.names, rosterChecks),
      ...groupErrors(grades.names, gradebookChecks),
      ...groupErrors(resources.names, resourceChecks),
      ...ordered(semanticChecks),
    ];
    if (diagnostics.length) return Effect.fail(diagnostics);
    const ctx = snapshot();
    const rosteringValidation = { indexes: ctx.rosteringIndexes, diagnostics: [] };
    const validation: OneRosterCsvFullValidationState = {
      rosteringValidation,
      gradebookValidation: { rosteringValidation, indexes: ctx.gradebookIndexes, diagnostics: [] },
      resourcesValidation: { rosteringValidation, indexes: ctx.resourcesIndexes, diagnostics: [] },
      enrollmentIndexes: enrollments.indexes,
      diagnostics: [],
    };
    return Effect.succeed({ packageValue: ctx.packageValue, validation });
  }
  return { accept, finish };
}

function validationSteps(
  source: ZipSource,
  options: OneRosterCsvFullZipValidationOptions,
  retain: boolean,
) {
  let state: ReturnType<typeof session> | undefined;
  function* acceptChunk(current: ReturnType<typeof session>, parts: readonly PackageRowEvent[]) {
    for (const part of parts) {
      if (part._tag !== "manifest") yield* current.accept(part);
    }
  }

  // Use the scanner's existing chunks so a partial ZIP piece can report errors immediately.
  const diagnostics = packageRows(source, options, { earlyErrors: !retain, eventLimit: 16 }).pipe(
    Stream.chunks,
    Stream.flatMap((parts) => {
      if (!state) {
        const first = parts[0];
        if (first._tag !== "manifest") return Stream.fail([missingManifestDiagnostic()]);
        state = session(first.manifest, options, retain);
      }
      return Stream.fromIteratorSucceed(acceptChunk(state, parts), 32);
    }),
  );
  return {
    diagnostics,
    finish: () => (state ? state.finish() : Effect.fail([missingManifestDiagnostic()])),
  };
}

/** Publish a full package only after ZIP integrity and all structural checks succeed. */
export function collectValidatedZip(
  source: ZipSource,
  options: OneRosterCsvFullZipValidationOptions,
) {
  return Effect.gen(function* () {
    const validation = validationSteps(source, options, true);
    yield* Stream.runDrain(validation.diagnostics);
    return yield* validation.finish();
  });
}

/** Emit failures as dependent tables arrive, without constructing a resolved package. */
export function zipDiagnostics(source: ZipSource, options: OneRosterCsvFullZipValidationOptions) {
  return Stream.toAsyncIterable(
    Stream.suspend(() => validationSteps(source, options, false).diagnostics).pipe(
      Stream.catch((errors) => Stream.fromIterable(errors)),
    ),
  );
}

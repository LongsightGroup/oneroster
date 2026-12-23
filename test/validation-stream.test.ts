import { Zip, ZipPassThrough } from "fflate";
import { describe, expect, it } from "vitest";
import {
  parseAndValidateOneRosterCsvFullZip,
  parseAndValidateOneRosterCsvFullZipStream,
  streamOneRosterCsvFullZipDiagnostics,
} from "../src/index.js";
import { fullCsvModes, validBulkFullGraphFiles } from "./fixtures/one-roster-csv-full-packages.js";
import { manifestCsv, zipPackage } from "./fixtures/one-roster-csv-package-fixtures.js";
import {
  resultRow,
  resultsCsv,
  lineItemRow,
  lineItemsCsv,
} from "./fixtures/one-roster-csv-gradebook-rows.js";
import {
  orgRow,
  demographicsCsv,
  demographicsRow,
  orgsCsv,
  usersCsv,
  userRow,
  classesCsv,
  classRow,
} from "./fixtures/one-roster-csv-rostering-rows.js";
import { userResourcesCsv, userResourceRow } from "./fixtures/one-roster-csv-resources-rows.js";

const manifest = manifestCsv({ modes: fullCsvModes("bulk") });
const files = validBulkFullGraphFiles();
const reversed = Object.fromEntries(Object.entries(files).toReversed());

describe("streaming full-package checks", () => {
  it("waits for forward references and late membership evidence without speculative errors", async () => {
    const bytes = zipPackage({ ...reversed, "manifest.csv": manifest });
    const diagnostics = streamOneRosterCsvFullZipDiagnostics(bytes);
    expect(await Array.fromAsync(diagnostics)).toEqual([]);
    expect(await Array.fromAsync(diagnostics)).toEqual([]);
    expect(await parseAndValidateOneRosterCsvFullZipStream(bytes)).toStrictEqual(
      parseAndValidateOneRosterCsvFullZip(bytes),
    );
  });

  it("keeps row order across validation batches and a table change after a late manifest", async () => {
    const users = Array.from({ length: 37 }, (_, i) =>
      userRow({ sourcedId: `user-${i}`, enabledUser: "invalid" }),
    );
    const bytes = zipPackage({
      "users.csv": usersCsv(users),
      "orgs.csv": orgsCsv([orgRow({ name: "" })]),
      "manifest.csv": manifestCsv({
        modes: new Map([
          ["users.csv", "bulk"],
          ["orgs.csv", "bulk"],
        ]),
      }),
    });
    const issues = await Array.fromAsync(streamOneRosterCsvFullZipDiagnostics(bytes));
    expect(issues).toMatchObject([
      ...users.map((_, i) => ({
        fileName: "users.csv",
        rowNumber: i + 2,
        code: "row.invalid_boolean",
      })),
      { fileName: "orgs.csv", rowNumber: 2, code: "row.missing_required_value" },
    ]);
    expect(await parseAndValidateOneRosterCsvFullZipStream(bytes)).toStrictEqual(
      parseAndValidateOneRosterCsvFullZip(bytes),
    );
  });

  it("reports a cross-file score error before unrelated files arrive and cancels on break", async () => {
    const bytes = zipPackage({
      "manifest.csv": manifest,
      "results.csv": resultsCsv([resultRow({ score: "101" })]),
      "lineItems.csv": lineItemsCsv([lineItemRow({ resultValueMin: "0", resultValueMax: "100" })]),
    });
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.subarray(0, -22));
      },
      cancel() {
        cancelled = true;
      },
    });
    const seen = [];
    for await (const diagnostic of streamOneRosterCsvFullZipDiagnostics(stream)) {
      seen.push(diagnostic);
      break;
    }
    expect(seen).toMatchObject([
      { code: "semantic.score_above_max", fileName: "results.csv", rowNumber: 2 },
    ]);
    expect(cancelled).toBe(true);
    expect(stream.locked).toBe(false);
  });

  it("preserves duplicate, list, reference and semantic diagnostics in canonical order for collectors", async () => {
    const bytes = zipPackage({
      "manifest.csv": manifest,
      ...reversed,
      "orgs.csv": orgsCsv([
        orgRow({ sourcedId: "org-root", type: "district" }),
        orgRow({}),
        orgRow({ type: "district" }),
      ]),
      "classes.csv": classesCsv([classRow({ termSourcedIds: "missing-a,as-1,missing-b" })]),
      "results.csv": resultsCsv([resultRow({ score: "101" })]),
      "lineItems.csv": lineItemsCsv([
        lineItemRow({ categorySourcedId: "missing", resultValueMin: "0", resultValueMax: "100" }),
      ]),
      "userResources.csv": userResourcesCsv([userResourceRow({ resourceSourcedId: "missing" })]),
    });
    const expected = parseAndValidateOneRosterCsvFullZip(bytes);
    if (expected._tag === "ok") throw new Error("Expected invalid graph");
    expect(await parseAndValidateOneRosterCsvFullZipStream(bytes)).toStrictEqual(expected);
    const diagnostics = await Array.fromAsync(streamOneRosterCsvFullZipDiagnostics(bytes));
    expect(diagnostics).toHaveLength(6);
    expect(diagnostics.map((d) => d.code).toSorted()).toEqual(
      expected.error.map((d) => d.code).toSorted(),
    );
  });

  it("distinguishes absent targets from targets that have yet to arrive", async () => {
    const bytes = zipPackage({
      "manifest.csv": manifestCsv({ modes: new Map([["classes.csv", "bulk"]]) }),
      "classes.csv": classesCsv([classRow()]),
    });
    const diagnostics = await Array.fromAsync(streamOneRosterCsvFullZipDiagnostics(bytes));
    expect(diagnostics.map((d) => d.code)).toEqual(Array(3).fill("reference.missing_target_file"));
  });

  it("skips checks relying on invalid records and preserves schema error precedence", async () => {
    const bytes = zipPackage({
      "manifest.csv": manifest,
      ...reversed,
      "users.csv": usersCsv([userRow({ enabledUser: "bad" })]),
    });
    expect(await Array.fromAsync(streamOneRosterCsvFullZipDiagnostics(bytes))).toMatchObject([
      { code: "row.invalid_boolean", fileName: "users.csv" },
    ]);
    expect(await parseAndValidateOneRosterCsvFullZipStream(bytes)).toStrictEqual(
      parseAndValidateOneRosterCsvFullZip(bytes),
    );
  });

  it("keeps a late archive failure visible after provisional findings", async () => {
    const bytes = zipPackage({
      "manifest.csv": manifest,
      ...files,
      "orgs.csv": orgsCsv([orgRow({}), orgRow({})]),
    }).subarray(0, -1);
    const diagnostics = await Array.fromAsync(streamOneRosterCsvFullZipDiagnostics(bytes));
    expect(diagnostics[0]?.code).toBe("reference.duplicate_sourced_id");
    expect(diagnostics.at(-1)?.code).toBe("zip.invalid_archive");
    expect(await parseAndValidateOneRosterCsvFullZipStream(bytes)).toMatchObject({
      _tag: "err",
      error: [{ code: "zip.invalid_archive" }],
    });
  });
});

// Leave the last entry open, including its data descriptor. No table or ZIP end is available.
function unfinishedTable(name: string, csv: string, earlier: Record<string, string> = {}) {
  const encoder = new TextEncoder();
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const archive = new Zip((error, data) => {
        if (error) throw error;
        controller.enqueue(data);
      });
      for (const [path, text] of Object.entries({ "manifest.csv": manifest, ...earlier })) {
        const file = new ZipPassThrough(path);
        archive.add(file);
        file.push(encoder.encode(text), true);
      }
      const file = new ZipPassThrough(name);
      archive.add(file);
      file.push(encoder.encode(csv + "\npartial-row-still-in-progress"), false);
    },
    cancel() {
      cancelled = true;
    },
  });
  return { stream, cancelled: () => cancelled };
}

describe("incremental validation inside a ZIP entry", () => {
  it.each([
    ["orgs.csv", orgsCsv([orgRow({}), orgRow({})]), "reference.duplicate_sourced_id", 3],
    ["users.csv", usersCsv([userRow({ enabledUser: "invalid" })]), "row.invalid_boolean", 2],
    ["orgs.csv", orgsCsv([orgRow({})]) + "\nshort", "table.row_width_mismatch", 3],
    [
      "lineItems.csv",
      lineItemsCsv([lineItemRow({ resultValueMin: "10", resultValueMax: "1" })]),
      "semantic.invalid_score_range",
      2,
    ],
  ] as const)("reports row errors before %s ends (case %#)", async (name, csv, code, rowNumber) => {
    const source = unfinishedTable(name, csv);
    const seen = [];
    for await (const issue of streamOneRosterCsvFullZipDiagnostics(source.stream)) {
      seen.push(issue);
      break;
    }
    expect(seen).toMatchObject([{ code, rowNumber, fileName: name }]);
    expect(source.cancelled()).toBe(true);
    expect(source.stream.locked).toBe(false);
  });

  it("runs lookups and score checks against a completed target while results are still arriving", async () => {
    const source = unfinishedTable(
      "results.csv",
      resultsCsv([
        resultRow({ lineItemSourcedId: "missing" }),
        resultRow({ sourcedId: "second", score: "101" }),
      ]),
      {
        "lineItems.csv": lineItemsCsv([
          lineItemRow({ resultValueMin: "0", resultValueMax: "100" }),
        ]),
      },
    );
    const seen = [];
    for await (const issue of streamOneRosterCsvFullZipDiagnostics(source.stream)) {
      seen.push(issue);
      if (seen.length === 2) break;
    }
    expect(seen).toMatchObject([
      { code: "reference.missing_target_record", field: "lineItemSourcedId", rowNumber: 2 },
      { code: "semantic.score_above_max", rowNumber: 3 },
    ]);
    expect(source.cancelled()).toBe(true);
  });

  it("drains long reference failures before reusing the row buffer", async () => {
    const terms = Array.from({ length: 40 }, (_, i) => `missing-${i}`).join(",");
    const bytes = zipPackage({
      "manifest.csv": manifest,
      ...files,
      "classes.csv": classesCsv([
        classRow({ sourcedId: "extra", termSourcedIds: terms }),
        classRow(),
        classRow({ courseSourcedId: "missing", schoolSourcedId: "org-root" }),
      ]),
    });
    const issues = await Array.fromAsync(streamOneRosterCsvFullZipDiagnostics(bytes));
    expect(issues).toHaveLength(43);
    expect(issues.slice(0, 40)).toEqual(
      Array(40).fill(
        expect.objectContaining({
          code: "reference.missing_target_record",
          field: "termSourcedIds",
          rowNumber: 2,
        }),
      ),
    );
    expect(issues.slice(40)).toMatchObject([
      { code: "reference.duplicate_sourced_id", rowNumber: 4 },
      { code: "reference.missing_target_record", field: "courseSourcedId", rowNumber: 4 },
      { code: "semantic.org_type_mismatch", rowNumber: 4 },
    ]);
    expect(await parseAndValidateOneRosterCsvFullZipStream(bytes)).toStrictEqual(
      parseAndValidateOneRosterCsvFullZip(bytes),
    );
  });

  it("waits for later rows in a self-reference and reports only unresolved parent IDs", async () => {
    const bytes = zipPackage({
      "manifest.csv": manifestCsv({ modes: new Map([["orgs.csv", "bulk"]]) }),
      "orgs.csv": orgsCsv([
        orgRow({ sourcedId: "child", parentSourcedId: "parent" }),
        orgRow({ sourcedId: "parent", parentSourcedId: "missing" }),
        orgRow({ sourcedId: "second", parentSourcedId: "child" }),
      ]),
    });
    expect(await Array.fromAsync(streamOneRosterCsvFullZipDiagnostics(bytes))).toMatchObject([
      {
        code: "reference.missing_target_record",
        fileName: "orgs.csv",
        rowNumber: 3,
        field: "parentSourcedId",
      },
    ]);
    expect(await parseAndValidateOneRosterCsvFullZipStream(bytes)).toStrictEqual(
      parseAndValidateOneRosterCsvFullZip(bytes),
    );
  });

  it("keeps the source location after releasing a forward-only table", async () => {
    const bytes = zipPackage({
      "manifest.csv": manifest,
      "demographics.csv": demographicsCsv([demographicsRow({ sourcedId: "missing-user" })]),
      ...Object.fromEntries(Object.entries(files).filter(([name]) => name !== "demographics.csv")),
    });
    expect(await Array.fromAsync(streamOneRosterCsvFullZipDiagnostics(bytes))).toMatchObject([
      {
        code: "reference.missing_target_record",
        fileName: "demographics.csv",
        rowNumber: 2,
        field: "sourcedId",
      },
    ]);
  });

  it("preserves structural precedence for an invalid header followed by a short row", async () => {
    const bytes = zipPackage({
      "manifest.csv": manifestCsv({ modes: new Map([["orgs.csv", "bulk"]]) }),
      "orgs.csv": "wrong,header\nshort",
    });
    expect(await Array.fromAsync(streamOneRosterCsvFullZipDiagnostics(bytes))).toMatchObject([
      { code: "table.row_width_mismatch", rowNumber: 2 },
    ]);
    expect(await parseAndValidateOneRosterCsvFullZipStream(bytes)).toStrictEqual(
      parseAndValidateOneRosterCsvFullZip(bytes),
    );
  });
});

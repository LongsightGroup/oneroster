import { describe, expect, it } from "vitest";
import {
  parseCsv,
  streamCsvRows,
  streamOneRosterCsvRecords,
  oneRosterCsvTableHeaders,
} from "../src/index.js";

const utf8 = new TextEncoder();

async function* failedSource() {
  yield "a\nb,";
  throw new Error("private input details");
}

describe("streamCsvRows", () => {
  it("handles every UTF-8 split, including BOM, multibyte characters, escaped quotes and CRLF", async () => {
    const text = '\uFEFFid,name,other\r\n1,"École, ""Nord"" 🐟",\r\n2,"",end';
    const bytes = utf8.encode(text);
    const expected = [
      { _tag: "ok", value: ["id", "name", "other"] },
      { _tag: "ok", value: ["1", 'École, "Nord" 🐟', ""] },
      { _tag: "ok", value: ["2", "", "end"] },
    ];
    expect(await Array.fromAsync(streamCsvRows(text))).toEqual(expected);
    expect(await Array.fromAsync(streamCsvRows(bytes))).toEqual(expected);
    await Promise.all(
      Array.from({ length: bytes.length + 1 }, async (_, i) => {
        expect(
          await Array.fromAsync(
            streamCsvRows([bytes.subarray(0, i), new Uint8Array(), bytes.subarray(i)]),
          ),
        ).toEqual(expected);
      }),
    );
    expect(await Array.fromAsync(streamCsvRows(["", ...text.split("")]))).toEqual(expected);
  });

  it("preserves interior BOMs and quoted spans across large blocks and partial characters", async () => {
    const long = "é".repeat(10000);
    const bytes = utf8.encode(`id,label\r\n\uFEFF1,"a,b"\r\n2,"${long}""tail"\r\n3,🐟\n4,end`);
    const split = bytes.indexOf(0xf0) + 2;
    expect(
      await Array.fromAsync(streamCsvRows([bytes.subarray(0, split), bytes.subarray(split)])),
    ).toEqual([
      { _tag: "ok", value: ["id", "label"] },
      { _tag: "ok", value: ["\uFEFF1", "a,b"] },
      { _tag: "ok", value: ["2", `${long}"tail`] },
      { _tag: "ok", value: ["3", "🐟"] },
      { _tag: "ok", value: ["4", "end"] },
    ]);
  });

  it("delivers earlier rows before a malformed UTF-8 line in a block", async () => {
    const bytes = Uint8Array.of(...utf8.encode("a\nb\nc\n"), 0xff, 10, 100, 10);
    expect(await Array.fromAsync(streamCsvRows(bytes))).toMatchObject([
      { _tag: "ok", value: ["a"] },
      { _tag: "ok", value: ["b"] },
      { _tag: "ok", value: ["c"] },
      { _tag: "err", error: { code: "csv.invalid_utf8" } },
    ]);
  });

  it("reports the earlier CSV error when the same block contains malformed UTF-8", async () => {
    const bytes = Uint8Array.of(...utf8.encode('a\n🐟bad"\n'), 0xff, 10);
    expect(await Array.fromAsync(streamCsvRows(bytes))).toMatchObject([
      { _tag: "ok", value: ["a"] },
      { _tag: "err", error: { code: "csv.unescaped_quote", rowNumber: 2, columnNumber: 6 } },
    ]);
  });

  it.each([
    "",
    "\uFEFF",
    "\n",
    "\r\n",
    "a,,",
    "a,b\n",
    '"a"""',
    '"a""',
    'ab"',
    '"a"x',
    '"a\r\nb"',
    "a\rb",
    "a\r",
    'ok\n🐟"',
  ])("matches complete parsing for %j", async (text) => {
    const options = { fileName: "input.csv" };
    const expected = parseCsv(text, options);
    const actual = await Array.fromAsync(streamCsvRows(text.split(""), options));
    const last = actual.at(-1);
    const result =
      last?._tag === "err"
        ? last
        : {
            _tag: "ok",
            value: { rows: actual.map((row) => (row._tag === "ok" ? row.value : row)) },
          };
    expect(result).toEqual(expected);
  });

  it.each([0xff, 0xc3])(
    "preserves completed rows before invalid or truncated UTF-8 ending in %i",
    async (bad) => {
      const bytes = Uint8Array.of(97, 10, 98, bad);
      expect(await Array.fromAsync(streamCsvRows([bytes]))).toMatchObject([
        { _tag: "ok", value: ["a"] },
        { _tag: "err", error: { code: "csv.invalid_utf8" } },
      ]);
    },
  );

  it("pulls on demand and closes the source when the consumer stops", async () => {
    let pulled = 0;
    let closed = false;
    async function* chunks() {
      try {
        pulled++;
        yield "one\ntwo\n";
        pulled++;
        yield "three\n";
      } finally {
        closed = true;
      }
    }
    const rows = streamCsvRows(chunks());
    expect(pulled).toBe(0);
    for await (const row of rows) {
      expect(row).toEqual({ _tag: "ok", value: ["one"] });
      break;
    }
    expect(pulled).toBe(1);
    expect(closed).toBe(true);
  });

  it("leaves a locked source under the original reader's control", async () => {
    const source = new ReadableStream<string>({
      start(controller) {
        controller.enqueue("owned");
        controller.close();
      },
    });
    const reader = source.getReader();
    try {
      expect(await Array.fromAsync(streamCsvRows(source))).toMatchObject([
        { _tag: "err", error: { code: "csv.read_failed" } },
      ]);
      expect(await reader.read()).toEqual({ done: false, value: "owned" });
    } finally {
      reader.releaseLock();
    }
  });

  it("cancels and unlocks web streams after a syntax failure", async () => {
    let cancelled = false;
    const source = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(utf8.encode('a\nb"bad\nignored'));
      },
      cancel() {
        cancelled = true;
      },
    });
    expect(await Array.fromAsync(streamCsvRows(source))).toMatchObject([
      { _tag: "ok", value: ["a"] },
      { _tag: "err", error: { code: "csv.unescaped_quote", rowNumber: 2, columnNumber: 2 } },
    ]);
    expect(cancelled).toBe(true);
    expect(source.locked).toBe(false);
  });

  it("returns a safe diagnostic instead of flushing an incomplete row on source failure", async () => {
    const rows = await Array.fromAsync(streamCsvRows(failedSource(), { fileName: "orgs.csv" }));
    expect(rows).toMatchObject([
      { _tag: "ok", value: ["a"] },
      {
        _tag: "err",
        error: { code: "csv.read_failed", rowNumber: 2, columnNumber: 3, fileName: "orgs.csv" },
      },
    ]);
    expect(JSON.stringify(rows)).not.toContain("private");
  });

  it("retains all rows across internal batches and starts fresh on another iteration", async () => {
    const expected = Array.from({ length: 257 }, (_, i) => ({ _tag: "ok", value: [String(i)] }));
    const rows = streamCsvRows([expected.map((row) => row.value.join(",")).join("\n")]);
    expect(await Array.fromAsync(rows)).toEqual(expected);
    expect(await Array.fromAsync(rows)).toEqual(expected);
  });
});

describe("streamOneRosterCsvRecords", () => {
  const header = oneRosterCsvTableHeaders["orgs.csv"].join(",");
  it("validates the header once and resumes after invalid rows with correct numbers", async () => {
    const chunks = [
      header + ",metadata.note\r",
      "\nshort\nwrong id,,,School,bad,,,x\n",
      "org-1,,,School,school,,,note",
    ];
    const rows = await Array.fromAsync(streamOneRosterCsvRecords("orgs.csv", "bulk", chunks));
    expect(rows).toMatchObject([
      { _tag: "err", error: [{ code: "table.row_width_mismatch", rowNumber: 2 }] },
      {
        _tag: "err",
        error: [
          { code: "row.invalid_guid", rowNumber: 3, field: "sourcedId" },
          { code: "row.invalid_enum", rowNumber: 3, field: "type" },
        ],
      },
      {
        _tag: "ok",
        value: {
          sourcedId: "org-1",
          name: "School",
          rowNumber: 4,
          lifecycle: { mode: "bulk" },
          metadata: { "metadata.note": "note" },
        },
      },
    ]);
  });

  it.each([
    ["", "table.missing_header"],
    [header + "\n", "table.missing_data_rows"],
    ["a,a\n1,2", "table.duplicate_header"],
    ["wrong\n1", "schema.header_order_mismatch"],
  ])("stops on an unusable table %j", async (input, code) => {
    const rows = await Array.fromAsync(streamOneRosterCsvRecords("orgs.csv", "bulk", [input]));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      _tag: "err",
      error: expect.arrayContaining([expect.objectContaining({ code, fileName: "orgs.csv" })]),
    });
  });

  it("yields a typed record before EOF and cancels the open reader on break", async () => {
    let cancelled = false;
    const source = new ReadableStream<string>({
      start(controller) {
        controller.enqueue(header + "\norg-1,active,2025-01-01T00:00:00.000Z,School,school,,\n");
      },
      cancel() {
        cancelled = true;
      },
    });
    for await (const row of streamOneRosterCsvRecords("orgs.csv", "delta", source)) {
      expect(row).toMatchObject({
        _tag: "ok",
        value: { name: "School", lifecycle: { mode: "delta", status: "active" } },
      });
      break;
    }
    expect(cancelled).toBe(true);
    expect(source.locked).toBe(false);
  });
});

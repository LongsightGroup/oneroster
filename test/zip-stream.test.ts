import { Zip, ZipDeflate, ZipPassThrough, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  parseAndValidateOneRosterCsvFullZip,
  parseAndValidateOneRosterCsvFullZipStream,
  parseOneRosterCsvFullZip,
  parseOneRosterCsvFullZipStream,
  parseOneRosterCsvZip,
  parseOneRosterCsvZipStream,
  streamOneRosterCsvZip,
  streamZipEntries,
} from "../src/index.js";
import { fullCsvModes, validBulkFullGraphFiles } from "./fixtures/one-roster-csv-full-packages.js";
import { manifestCsv, zipPackage } from "./fixtures/one-roster-csv-package-fixtures.js";

function* chunks(bytes: Uint8Array, size: number) {
  for (let i = 0; i < bytes.length; i += size) yield bytes.subarray(i, i + size);
}

function descriptorZip(names: readonly string[]) {
  const output: number[] = [];
  const archive = new Zip((error, bytes) => {
    if (error) throw error;
    output.push(...bytes);
  });
  for (const [index, name] of names.entries()) {
    const file = index === 0 ? new ZipPassThrough(name) : new ZipDeflate(name);
    archive.add(file);
    file.push(Uint8Array.of(1, 2, 3), true);
  }
  archive.end();
  return Uint8Array.from(output);
}

describe("streamZipEntries", () => {
  const names = ["first.csv", "second.csv"];
  const bytes = descriptorZip(names);

  it.each([1, 3, 17, 4096])(
    "reads stored and deflated descriptors in %i-byte chunks",
    async (size) => {
      expect(await Array.fromAsync(streamZipEntries(chunks(bytes, size)))).toStrictEqual(
        names.map((path) => ({ _tag: "ok", value: { path, bytes: Uint8Array.of(1, 2, 3) } })),
      );
    },
  );

  it.each([
    [{ maxEntries: 1 }, "zip.entry_count_exceeded"],
    [{ maxEntryBytes: 2 }, "zip.entry_too_large"],
    [{ maxTotalEntryBytes: 5 }, "zip.total_uncompressed_size_exceeded"],
    [{ maxCompressedBytes: bytes.length - 1 }, "zip.input_too_large"],
  ] as const)("enforces %j while reading", async (limits, code) => {
    const results = await Array.fromAsync(streamZipEntries(chunks(bytes, 5), { limits }));
    expect(results.at(-1)).toMatchObject({ _tag: "err", error: { code } });
  });

  it.each([
    [["a.csv", "a.csv"], "zip.entry_duplicate_name"],
    [["../a.csv"], "zip.entry_path_traversal"],
  ] as const)("rejects %j", async (paths, code) => {
    const results = await Array.fromAsync(streamZipEntries(descriptorZip(paths)));
    expect(results.at(-1)).toMatchObject({ _tag: "err", error: { code } });
  });

  it("invalidates provisional entries on checksum failure", async () => {
    const corrupt = zipSync({ "a.csv": Uint8Array.of(1) }, { level: 0 });
    corrupt[30 + "a.csv".length] = 2;
    expect(await Array.fromAsync(streamZipEntries(corrupt))).toMatchObject([
      { _tag: "ok" },
      { _tag: "err", error: { code: "zip.invalid_archive" } },
    ]);
  });

  it("keeps source errors private", async () => {
    const source = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.error(new Error("private details"));
      },
    });
    const result = await Array.fromAsync(streamZipEntries(source));
    expect(result).toMatchObject([{ _tag: "err", error: { code: "zip.read_failed" } }]);
    expect(JSON.stringify(result)).not.toContain("private details");
    expect(source.locked).toBe(false);
  });
});

describe("streamed CSV packages", () => {
  it("preserves independent header maps across rows and files before the manifest", async () => {
    const bytes = zipPackage({
      "users.csv": 'username,sourcedId,metadata.note\n"Lee, A",u1,first\nBob,u2,',
      "manifest.csv": manifestCsv({
        modes: new Map([
          ["users.csv", "bulk"],
          ["orgs.csv", "bulk"],
        ]),
      }),
      "orgs.csv": "sourcedId,name\no1,School",
    });
    const result = await parseOneRosterCsvZipStream(chunks(bytes, 7));
    expect(result).toStrictEqual(parseOneRosterCsvZip(bytes));
    if (result._tag === "err") throw new Error("Expected valid tables");
    expect(
      result.value.tables
        .find((t) => t.fileName === "users.csv")
        ?.rows.map((r) => r.valuesByHeader),
    ).toStrictEqual([
      { username: "Lee, A", sourcedId: "u1", "metadata.note": "first" },
      { username: "Bob", sourcedId: "u2", "metadata.note": "" },
    ]);
  });

  it.each(["bulk", "delta"] as const)(
    "matches all collected %s APIs with a late manifest",
    async (mode) => {
      const bytes = zipPackage({
        ...validBulkFullGraphFiles(mode),
        "manifest.csv": manifestCsv({ modes: fullCsvModes(mode) }),
      });
      expect(await parseOneRosterCsvZipStream(chunks(bytes, 7))).toStrictEqual(
        parseOneRosterCsvZip(bytes),
      );
      expect(await parseOneRosterCsvFullZipStream(chunks(bytes, 13))).toStrictEqual(
        parseOneRosterCsvFullZip(bytes),
      );
      const result = await parseAndValidateOneRosterCsvFullZipStream(chunks(bytes, 1), {
        referenceMode: "allRows",
      });
      expect(result._tag).toBe("ok");
      expect(result).toStrictEqual(
        parseAndValidateOneRosterCsvFullZip(bytes, { referenceMode: "allRows" }),
      );
    },
  );

  const manifest = manifestCsv({
    modes: new Map([
      ["orgs.csv", "bulk"],
      ["users.csv", "bulk"],
    ]),
  });
  it("releases earlier tables after the manifest and preserves archive order", async () => {
    const bytes = zipPackage({
      "users.csv": "id\n1",
      "manifest.csv": manifest,
      "orgs.csv": "id\n2",
    });
    expect(await Array.fromAsync(streamOneRosterCsvZip(chunks(bytes, 9)))).toMatchObject([
      { value: { _tag: "manifest" } },
      { value: { _tag: "table", table: { fileName: "users.csv" } } },
      { value: { _tag: "table", table: { fileName: "orgs.csv" } } },
    ]);
  });

  it("collects missing, unknown and malformed table diagnostics in catalog order", async () => {
    const bytes = zipPackage({
      "users.csv": "id\n1,2",
      "manifest.csv": manifest,
      "other.txt": "x",
      "resources.csv": "id\n2",
    });
    const result = await parseOneRosterCsvZipStream(bytes);
    expect(result._tag).toBe("err");
    expect(result).toStrictEqual(parseOneRosterCsvZip(bytes));
  });

  it("reports unknown paths after an invalid manifest", async () => {
    const bytes = zipPackage({ "manifest.csv": "invalid", "users.csv": "id\n1", "extra.txt": "x" });
    expect(await parseOneRosterCsvZipStream(chunks(bytes, 4))).toStrictEqual(
      parseOneRosterCsvZip(bytes),
    );
  });

  it("requires the final ZIP directory before returning a package", async () => {
    const bytes = zipPackage({ "manifest.csv": manifestCsv() });
    expect(await parseOneRosterCsvZipStream(bytes.subarray(0, -1))).toMatchObject({
      _tag: "err",
      error: [{ code: "zip.invalid_archive" }],
    });
  });

  it("yields before EOF and cancels an open source on break", async () => {
    let cancelled = false;
    const source = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(zipPackage({ "manifest.csv": manifestCsv() }).subarray(0, -22));
      },
      cancel() {
        cancelled = true;
      },
    });
    for await (const part of streamOneRosterCsvZip(source)) {
      expect(part).toMatchObject({ value: { _tag: "manifest" } });
      break;
    }
    expect(cancelled).toBe(true);
    expect(source.locked).toBe(false);
  });
});

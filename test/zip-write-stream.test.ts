import { describe, expect, it } from "vitest";
import * as csv from "../src/index.js";
import { fullCsvModes, validBulkFullGraphFiles } from "./fixtures/one-roster-csv-full-packages.js";
import { manifestCsv, zipPackage } from "./fixtures/one-roster-csv-package-fixtures.js";

function unwrap<A, E>(result: csv.Result<A, E>): A {
  if (result._tag === "err") throw new Error(JSON.stringify(result.error));
  return result.value;
}
async function* bytes(output: csv.OneRosterCsvZipOutput) {
  for await (const part of output) yield unwrap(part);
}
async function collect(output: csv.OneRosterCsvZipOutput) {
  const chunks = await Array.fromAsync(bytes(output));
  const result = new Uint8Array(chunks.reduce((length, chunk) => length + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}
function full(mode: "bulk" | "delta") {
  return unwrap(
    csv.parseOneRosterCsvFullZip(
      zipPackage({
        "manifest.csv": manifestCsv({ modes: fullCsvModes(mode) }),
        ...validBulkFullGraphFiles(mode),
      }),
    ),
  );
}

describe("streaming CSV package exports", () => {
  it.each(["bulk", "delta"] as const)("round trips %s through both ZIP streams", async (mode) => {
    const pkg = full(mode);
    const result = await csv.parseAndValidateOneRosterCsvFullZipStream(
      bytes(csv.writeOneRosterCsvFullZipStream(pkg)),
      { referenceMode: "allRows" },
    );
    expect(unwrap(result).fullPackage).toStrictEqual(
      unwrap(csv.parseOneRosterCsvFullZip(unwrap(csv.writeOneRosterCsvFullZip(pkg)))),
    );
  });

  it("preserves file order and exact CSV bytes across all writer profiles", async () => {
    const pkg = full("delta");
    const { rosteringPackage: r, gradebookPackage: g, resourcesPackage: s } = pkg;
    const options = { lineEnding: "\r\n" } as const;
    const records = { ...r, ...g, ...s };
    const pairs = [
      [
        csv.writeOneRosterCsvFullZipStream(pkg, options),
        csv.writeOneRosterCsvFullZip(pkg, options),
      ],
      [
        csv.writeOneRosterCsvRosteringZipStream(r, options),
        csv.writeOneRosterCsvRosteringZip(r, options),
      ],
      [
        csv.writeOneRosterCsvGradebookZipStream(g, options),
        csv.writeOneRosterCsvGradebookZip(g, options),
      ],
      [
        csv.writeOneRosterCsvResourcesZipStream(s, options),
        csv.writeOneRosterCsvResourcesZip(s, options),
      ],
      [
        csv.writeOneRosterCsvPackageZipStream(r.rawPackage, options),
        csv.writeOneRosterCsvPackageZip(r.rawPackage, options),
      ],
      [
        csv.writeOneRosterCsvFullPackageZipFromRecordsStream(records, options),
        csv.writeOneRosterCsvFullPackageZipFromRecords(records, options),
      ],
    ] as const;
    await Promise.all(
      pairs.map(async ([stream, expected]) => {
        expect(unwrap(csv.readZipEntries(await collect(stream)))).toStrictEqual(
          unwrap(csv.readZipEntries(unwrap(expected))),
        );
      }),
    );
  });

  it("keeps metadata, quoting and separators across multiple output batches", async () => {
    const org = full("bulk").rosteringPackage.orgs[0];
    if (!org) throw new Error("Missing fixture");
    const records = {
      orgs: Array.from({ length: 500 }, (_, index) => ({
        ...org,
        name: 'École, "Nord" ' + index,
        metadata: { "metadata.label": "α".repeat(90) },
      })),
    };
    const options = {
      lineEnding: "\r\n",
      source: { systemCode: "X", systemName: "Export" },
    } as const;
    const output = csv.writeOneRosterCsvFullPackageZipFromRecordsStream(records, options);
    expect(unwrap(csv.readZipEntries(await collect(output)))).toStrictEqual(
      unwrap(csv.writeOneRosterCsvFullPackageEntriesFromRecords(records, options)),
    );
  });

  it("fails before emitting bytes on a missing manifest-supplied table", async () => {
    const options = { fileModes: { "users.csv": "delta" } } as const;
    expect(
      await Array.fromAsync(csv.writeOneRosterCsvFullPackageZipFromRecordsStream({}, options)),
    ).toStrictEqual([csv.writeOneRosterCsvFullPackageZipFromRecords({}, options)]);
  });

  it("stops with the original location when a record fails after the manifest", async () => {
    const user = full("bulk").rosteringPackage.users[0];
    if (!user) throw new Error("Missing fixture");
    const records = { users: [{ ...user, username: "", rowNumber: 9 }] };
    const parts = await Array.fromAsync(
      csv.writeOneRosterCsvFullPackageZipFromRecordsStream(records),
    );
    expect(parts[0]?._tag).toBe("ok");
    expect(parts.at(-1)).toMatchObject({
      _tag: "err",
      error: [
        { code: "write.invalid_record", fileName: "users.csv", field: "username", rowNumber: 9 },
      ],
    });
    expect(
      (await Array.fromAsync(csv.streamZipEntries(parts.slice(0, -1).map(unwrap)))).at(-1),
    ).toMatchObject({ _tag: "err", error: { code: "zip.invalid_archive" } });
  });

  it("reports CSV field positions after a batch boundary", async () => {
    const raw = unwrap(
      csv.parseOneRosterCsvZip(
        zipPackage({
          "manifest.csv": manifestCsv({ modes: new Map([["users.csv", "bulk"]]) }),
          "users.csv": "id\n1",
        }),
      ),
    );
    const table = raw.tables[0];
    if (!table) throw new Error("Missing fixture");
    const pkg = {
      ...raw,
      tables: [
        {
          ...table,
          rows: ["x".repeat(20000), "bad\nfield"].map((value, i) => ({
            values: [value],
            valuesByHeader: { id: value },
            rowNumber: i + 2,
          })),
        },
      ],
    };
    const parts = await Array.fromAsync(csv.writeOneRosterCsvPackageZipStream(pkg));
    expect(parts.at(-1)).toMatchObject({
      _tag: "err",
      error: [
        { code: "csv.field_line_break", fileName: "users.csv", rowNumber: 3, columnNumber: 1 },
      ],
    });
  });
});

describe("direct streaming ZIP files", () => {
  it("preserves UTF-8 across surrogate boundaries and handles empty byte sources", async () => {
    const files = {
      "users.csv": new Uint8Array(),
      "manifest.csv": "x".repeat(16383) + "🌿",
      "orgs.csv": Uint8Array.of(255, 0),
    };
    const output = csv.writeOneRosterCsvPackageZipFromFilesStream(files);
    expect(unwrap(csv.readZipEntries(await collect(output)))).toStrictEqual(
      unwrap(csv.readZipEntries(unwrap(csv.writeOneRosterCsvPackageZipFromFiles(files)))),
    );
  });

  it("rejects invalid paths and duplicates before reading any bytes", async () => {
    const entries = ["../users.csv", "extra.csv", "orgs.csv", "orgs.csv"].map((path) => ({
      path,
      bytes: new Uint8Array(),
    }));
    expect(
      await Array.fromAsync(csv.writeOneRosterCsvPackageZipFromEntriesStream(entries)),
    ).toStrictEqual([csv.writeOneRosterCsvPackageZipFromEntries(entries)]);
  });

  it("cancels an active Web stream before opening the next file", async () => {
    let cancelled = false;
    const source = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(256 * 1024));
      },
      cancel() {
        cancelled = true;
      },
    });
    let opened = false;
    async function* later() {
      opened = true;
      yield Uint8Array.of(1);
    }
    const output = csv.writeOneRosterCsvPackageZipFromFilesStream({
      "users.csv": later(),
      "manifest.csv": source,
    });
    for await (const part of output) {
      expect(part._tag).toBe("ok");
      break;
    }
    expect(cancelled).toBe(true);
    expect(source.locked).toBe(false);
    expect(opened).toBe(false);
  });

  it("reports a source failure without leaking its message", async () => {
    const parts = await Array.fromAsync(
      csv.writeOneRosterCsvPackageZipFromFilesStream({
        "manifest.csv": "header",
        "orgs.csv": broken(),
      }),
    );
    expect(parts.at(-1)).toMatchObject({
      _tag: "err",
      error: [{ code: "write.zip_source_failed", fileName: "orgs.csv" }],
    });
    expect(JSON.stringify(parts.at(-1))).not.toContain("private details");
  });
});

async function* broken() {
  yield Uint8Array.of(1);
  throw new Error("private details");
}

function firstOrg(mode: "bulk" | "delta" = "bulk") {
  const org = full(mode).rosteringPackage.orgs[0];
  if (!org) throw new Error("Missing organization fixture");
  return org;
}

async function* recordsFrom<T>(rows: readonly T[]) {
  yield* rows;
}

describe("single-pass typed record inputs", () => {
  it.each(["bulk", "delta"] as const)(
    "matches typed collection output for %s across profiles",
    async (mode) => {
      const { rosteringPackage, gradebookPackage, resourcesPackage } = full(mode);
      const orgs = rosteringPackage.orgs.map((org, index) =>
        Object.assign({}, org, {
          metadata: { "metadata.z": "École", "metadata.a": String(index) },
        }),
      );
      const { results } = gradebookPackage;
      const { resources } = resourcesPackage;
      const options = {
        lineEnding: "\r\n",
        source: { systemName: "Export", systemCode: "X" },
      } as const;
      const opened: string[] = [];
      const output = csv.writeOneRosterCsvFullPackageZipFromRecordStreams(
        {
          "results.csv": {
            mode,
            records: async () => {
              opened.push("results");
              return recordsFrom(results);
            },
          },
          "resources.csv": {
            mode,
            records: () => {
              opened.push("resources");
              return resources;
            },
          },
          "orgs.csv": {
            mode,
            metadataHeaders: ["metadata.z", "metadata.a"],
            records: recordsFrom(orgs),
          },
        },
        options,
      );
      expect(opened).toStrictEqual([]);
      const actual = unwrap(csv.readZipEntries(await collect(output)));
      expect(opened).toStrictEqual(["resources", "results"]);
      expect(actual).toStrictEqual(
        unwrap(
          csv.writeOneRosterCsvFullPackageEntriesFromRecords({ orgs, results, resources }, options),
        ),
      );
    },
  );

  it("closes each paged cursor before opening the next file and accepts short pages", async () => {
    const org = firstOrg();
    const events: string[] = [];
    const output = csv.writeOneRosterCsvFullPackageZipFromRecordStreams({
      "orgs.csv": {
        mode: "bulk",
        records: () => {
          events.push("open");
          const pages = [[org], [org], []];
          return {
            async read() {
              events.push("read");
              return pages.shift() ?? [];
            },
            async close() {
              events.push("close");
            },
          };
        },
      },
      "users.csv": {
        mode: "bulk",
        records: () => {
          events.push("users");
          return full("bulk").rosteringPackage.users;
        },
      },
    });
    const result = unwrap(await csv.parseOneRosterCsvFullZipStream(bytes(output)));
    expect(result.rosteringPackage.orgs).toHaveLength(2);
    expect(events).toEqual(["open", "read", "read", "read", "close", "users"]);
  });

  it("limits cursor pulls and closes on cancellation during a table", async () => {
    const org = { ...firstOrg(), name: "x".repeat(4096) };
    let reads = 0;
    let closed = 0;
    let later = false;
    const output = csv.writeOneRosterCsvFullPackageZipFromRecordStreams({
      "orgs.csv": {
        mode: "bulk",
        records: () => ({
          async read(size) {
            reads++;
            return reads <= 10 ? Array.from({ length: size }, () => org) : [];
          },
          async close() {
            closed++;
          },
        }),
      },
      "users.csv": {
        mode: "bulk",
        records: () => {
          later = true;
          return [];
        },
      },
    });
    for await (const chunk of bytes(output)) {
      if (reads > 0 && chunk.length) break;
    }
    expect(reads).toBe(1);
    expect(closed).toBe(1);
    expect(later).toBe(false);
  });

  it("rejects invalid header declarations before opening a factory", async () => {
    let opened = false;
    const parts = await Array.fromAsync(
      csv.writeOneRosterCsvFullPackageZipFromRecordStreams({
        "orgs.csv": {
          mode: "bulk",
          metadataHeaders: ["metadata.a", "metadata.a"],
          records: () => {
            opened = true;
            return [];
          },
        },
        "users.csv": { mode: "bulk", metadataHeaders: ["id"], records: [] },
      }),
    );
    expect(parts).toMatchObject([
      {
        _tag: "err",
        error: [
          { code: "write.invalid_metadata_header", fileName: "orgs.csv" },
          { code: "write.invalid_metadata_header", fileName: "users.csv" },
        ],
      },
    ]);
    expect(opened).toBe(false);
  });

  it("closes the async iterator on undeclared metadata without disclosing column names or values", async () => {
    const org = firstOrg();
    let closed = false;
    let resumed = false;
    async function* rows() {
      try {
        yield { ...org, metadata: {} };
        yield { ...org, rowNumber: 8, metadata: { "metadata.private": "private" } };
        resumed = true;
      } finally {
        closed = true;
      }
    }
    const parts = await Array.fromAsync(
      csv.writeOneRosterCsvFullPackageZipFromRecordStreams({
        "orgs.csv": { mode: "bulk", records: rows() },
      }),
    );
    expect(parts.at(-1)).toMatchObject({
      _tag: "err",
      error: [{ code: "write.undeclared_metadata", fileName: "orgs.csv", rowNumber: 8 }],
    });
    expect(JSON.stringify(parts.at(-1))).not.toContain("private");
    expect(closed).toBe(true);
    expect(resumed).toBe(false);
  });

  it.each(["open", "read", "close"] as const)(
    "sanitizes %s failures and closes a cursor once",
    async (stage) => {
      let closed = 0;
      const output = csv.writeOneRosterCsvFullPackageZipFromRecordStreams({
        "orgs.csv": {
          mode: "bulk",
          records: async () => {
            if (stage === "open") throw new Error("private");
            return {
              async read() {
                if (stage === "read") throw new Error("private");
                return [];
              },
              async close() {
                closed++;
                throw new Error("private");
              },
            };
          },
        },
      });
      const parts = await Array.fromAsync(output);
      expect(parts.at(-1)).toMatchObject({
        _tag: "err",
        error: [{ code: "write.record_source_failed", fileName: "orgs.csv" }],
      });
      expect(JSON.stringify(parts.at(-1))).not.toContain("private");
      expect(closed).toBe(stage === "open" ? 0 : 1);
    },
  );

  it("rejects an empty declared source", async () => {
    const parts = await Array.fromAsync(
      csv.writeOneRosterCsvFullPackageZipFromRecordStreams({
        "orgs.csv": { mode: "bulk", records: [] },
      }),
    );
    expect(parts.at(-1)).toMatchObject({
      _tag: "err",
      error: [{ code: "write.empty_record_source", fileName: "orgs.csv" }],
    });
  });

  it("stops at a lifecycle mismatch and releases the cursor", async () => {
    const org = firstOrg("delta");
    let closed = 0;
    const output = csv.writeOneRosterCsvFullPackageZipFromRecordStreams({
      "orgs.csv": {
        mode: "bulk",
        records: () => ({
          async read() {
            return [org];
          },
          async close() {
            closed++;
          },
        }),
      },
    });
    const parts = await Array.fromAsync(output);
    expect(parts.at(-1)).toMatchObject({
      _tag: "err",
      error: [
        {
          code: "write.table_mode_mismatch",
          fileName: "orgs.csv",
          rowNumber: org.rowNumber,
          actual: "delta",
          expected: "bulk",
        },
      ],
    });
    expect(closed).toBe(1);
  });
});

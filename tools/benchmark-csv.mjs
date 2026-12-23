/* oxlint-disable import/no-nodejs-modules, eslint/no-console */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { cpus, tmpdir, totalmem } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { methods, chunkBytes, generate, measure } from "./csv-workload.mjs";
const mib = 1024 * 1024;

function worker(...args) {
  return JSON.parse(
    execFileSync(process.execPath, [import.meta.filename, "worker", ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    }),
  );
}
function median(values) {
  const sorted = values.toSorted((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}
function benchmark() {
  const { values } = parseArgs({
    options: {
      sizes: { type: "string", default: "10000,50000,100000" },
      runs: { type: "string", default: "3" },
      json: { type: "string" },
      "manifest-last": { type: "boolean", default: false },
    },
  });
  const sizes = values.sizes.split(",").map(Number);
  const runs = Number(values.runs);
  if (![...sizes, runs].every((n) => Number.isSafeInteger(n) && n > 0))
    throw new Error("Use positive integers for --sizes and --runs");
  const environment = {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    cpu: cpus()[0].model,
    memoryBytes: totalmem(),
    chunkBytes,
    manifestLast: values["manifest-last"],
    runs,
  };
  console.log(environment);
  const folder = mkdtempSync(join(tmpdir(), "oneroster-bench-"));
  const results = [];
  try {
    for (const students of sizes) {
      const path = join(folder, "roster.zip");
      const fixture = worker(
        "generate",
        path,
        String(students),
        values["manifest-last"] ? "last" : "first",
      );
      console.log(
        `\n${students} students, ${fixture.rows} rows, ${(fixture.expandedBytes / mib).toFixed(2)} MiB CSV, ${(fixture.zipBytes / mib).toFixed(2)} MiB ZIP`,
      );
      const samples = [];
      for (let trial = 0; trial < runs; trial++) {
        for (let offset = 0; offset < methods.length; offset++) {
          const method = methods[(trial + offset) % methods.length];
          const sample = worker(method, path, JSON.stringify(fixture.counts));
          samples.push({ ...sample, trial: trial + 1 });
          console.log(
            `  ${trial + 1} ${method}: ${sample.elapsedMs.toFixed(0)} ms, ${(sample.peakBytes / mib).toFixed(1)} MiB peak RSS`,
          );
        }
      }
      const summary = methods.map((method) => {
        const group = samples.filter((s) => s.method === method);
        const ms = median(group.map((s) => s.elapsedMs));
        return {
          method,
          medianMs: Math.round(ms),
          rowsPerSecond: Math.round((1000 * fixture.rows) / ms),
          medianPeakMiB: Number((median(group.map((s) => s.peakBytes)) / mib).toFixed(1)),
        };
      });
      console.table(summary);
      results.push({ fixture, samples, summary });
    }
    if (values.json)
      writeFileSync(values.json, JSON.stringify({ environment, results }, null, 2) + "\n");
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
if (process.argv[2] === "worker") {
  const [method, path, arg] = process.argv.slice(3);
  console.log(
    JSON.stringify(
      method === "generate"
        ? generate(path, Number(arg), process.argv[6] === "last")
        : await measure(path, method, JSON.parse(arg)),
    ),
  );
} else benchmark();

/* oxlint-disable import/no-nodejs-modules, eslint/no-console */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { Session } from "node:inspector/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { generate, measure, methods, chunkBytes } from "./csv-workload.mjs";

const samplingInterval = 64 * 1024;
const cpuIntervalMicros = 1000;

function summarize(profile, kind) {
  const frames = new Map();
  const modules = new Map();
  function visit(node) {
    const { functionName, url, lineNumber } = node.callFrame;
    const file = basename(url) || functionName || "(unknown)";
    const key = `${file}:${lineNumber + 1} ${functionName || "(anonymous)"}`;
    const weight = kind === "cpu" ? node.hitCount : node.selfSize;
    modules.set(file, (modules.get(file) ?? 0) + weight);
    frames.set(key, (frames.get(key) ?? 0) + weight);
    if (kind === "heap") for (const child of node.children ?? []) visit(child);
  }
  if (kind === "cpu") profile.nodes.forEach(visit);
  else visit(profile.head);
  const total = [...frames.values()].reduce((a, b) => a + b, 0);
  const top = [...frames]
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([frame, weight]) => ({
      frame,
      weight,
      percent: Number(((100 * weight) / total).toFixed(2)),
    }));
  return { total, top, byFile: Object.fromEntries([...modules].toSorted((a, b) => b[1] - a[1])) };
}
async function capture(kind, method, path, counts, output) {
  const session = new Session();
  session.connect();
  try {
    if (kind === "cpu") {
      await session.post("Profiler.enable");
      await session.post("Profiler.setSamplingInterval", { interval: cpuIntervalMicros });
      await session.post("Profiler.start");
    } else {
      // Include short-lived allocations even if V8 has already reclaimed them.
      await session.post("HeapProfiler.startSampling", {
        samplingInterval,
        includeObjectsCollectedByMajorGC: true,
        includeObjectsCollectedByMinorGC: true,
      });
    }
    await measure(path, method, counts);
    const { profile } = await session.post(
      kind === "cpu" ? "Profiler.stop" : "HeapProfiler.stopSampling",
    );
    writeFileSync(join(output, `${method}.${kind}profile`), JSON.stringify(profile));
    return summarize(profile, kind);
  } finally {
    session.disconnect();
  }
}
function profileRoster() {
  const { values } = parseArgs({
    options: { students: { type: "string", default: "50000" }, out: { type: "string" } },
  });
  const students = Number(values.students);
  if (!Number.isSafeInteger(students) || students < 1)
    throw new Error("Use a positive integer for --students");
  const output = values.out
    ? resolve(values.out)
    : mkdtempSync(join(tmpdir(), "oneroster-profile-"));
  if (values.out) mkdirSync(output);
  console.log("Profiles", output);
  const path = join(output, "roster.zip");
  try {
    const fixture = generate(path, students, false);
    const results = [];
    for (const method of methods) {
      for (const kind of ["cpu", "heap"]) {
        const sample = JSON.parse(
          execFileSync(
            process.execPath,
            [
              import.meta.filename,
              "worker",
              kind,
              method,
              path,
              JSON.stringify(fixture.counts),
              output,
            ],
            { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
          ),
        );
        if (kind === "heap") sample.estimatedBytesPerRow = Math.round(sample.total / fixture.rows);
        console.log(
          method,
          kind,
          kind === "heap"
            ? sample.estimatedBytesPerRow + " estimated bytes/row"
            : sample.total + " samples",
        );
        console.table(sample.top.slice(0, 6));
        results.push({ method, kind, ...sample });
      }
    }
    writeFileSync(
      join(output, "summary.json"),
      JSON.stringify(
        {
          node: process.version,
          fixture,
          chunkBytes,
          samplingInterval,
          cpuIntervalMicros,
          results,
        },
        null,
        2,
      ) + "\n",
    );
  } finally {
    rmSync(path, { force: true });
  }
}
if (process.argv[2] === "worker") {
  const [kind, method, path, counts, output] = process.argv.slice(3);
  console.log(JSON.stringify(await capture(kind, method, path, JSON.parse(counts), output)));
} else profileRoster();

/* oxlint-disable import/no-nodejs-modules */
import { createReadStream, readFileSync, writeFileSync } from "node:fs";
import { zipSync } from "fflate";
import * as csv from "../dist/index.js";

export const methods = ["sync", "stream-full", "stream-diagnostics"];
export const chunkBytes = 64 * 1024;

// Generate one bulk roster per size, in a process separate from every timed import.
export function generate(path, students, manifestLast) {
  const files = {};
  const counts = {};
  const encoder = new TextEncoder();
  let expandedBytes = 0;
  function add(name, count, makeRow) {
    const header = csv.oneRosterCsvTableHeaders[name];
    const lines = [header.join(",")];
    for (let i = 0; i < count; i++) {
      const row = makeRow(i);
      lines.push(header.map((field) => row[field] ?? "").join(","));
    }
    counts[name] = count;
    files[name] = encoder.encode(lines.join("\n"));
    expandedBytes += files[name].length;
  }
  const classes = 2 * Math.ceil(students / 25);
  add("academicSessions.csv", 1, () => ({
    sourcedId: "year",
    title: "School Year",
    type: "schoolYear",
    startDate: "2024-08-01",
    endDate: "2025-06-01",
    schoolYear: "2025",
  }));
  add("orgs.csv", 1, () => ({ sourcedId: "school", name: "School", type: "school" }));
  add("courses.csv", 2, (i) => ({
    sourcedId: `course-${i}`,
    title: `Course ${i}`,
    orgSourcedId: "school",
    schoolYearSourcedId: "year",
  }));
  add("classes.csv", classes, (i) => ({
    sourcedId: `class-${i}`,
    title: `Class ${i}`,
    classType: "scheduled",
    courseSourcedId: `course-${i % 2}`,
    schoolSourcedId: "school",
    termSourcedIds: "year",
  }));
  add("users.csv", students, (i) => ({
    sourcedId: `user-${i}`,
    enabledUser: "true",
    username: `student-${i}`,
    givenName: "Student",
    familyName: `Family ${i}`,
    grades: "9",
    primaryOrgSourcedId: "school",
  }));
  add("roles.csv", students, (i) => ({
    sourcedId: `role-${i}`,
    userSourcedId: `user-${i}`,
    roleType: "primary",
    role: "student",
    orgSourcedId: "school",
  }));
  add("enrollments.csv", students * 2, (i) => ({
    sourcedId: `enrollment-${i}`,
    classSourcedId: `class-${2 * Math.floor(i / 50) + (i % 2)}`,
    schoolSourcedId: "school",
    userSourcedId: `user-${Math.floor(i / 2)}`,
    role: "student",
    primary: "true",
  }));
  const modes = csv.createOneRosterManifestFileModes(Object.keys(files));
  const manifest = csv.writeCsvBytes(csv.oneRosterManifestRows(modes));
  if (manifest._tag === "err") throw new Error(manifest.error.code);
  const archive = zipSync(
    manifestLast
      ? { ...files, "manifest.csv": manifest.value }
      : { "manifest.csv": manifest.value, ...files },
  );
  writeFileSync(path, archive);
  return {
    students,
    counts,
    rows: Object.values(counts).reduce((a, b) => a + b, 0),
    expandedBytes: expandedBytes + manifest.value.length,
    zipBytes: archive.length,
  };
}

export async function measure(path, method, counts) {
  const baseline = process.memoryUsage.rss();
  const start = performance.now();
  let result;
  if (method === "sync") {
    result = csv.parseAndValidateOneRosterCsvFullZip(readFileSync(path));
  } else {
    const source = createReadStream(path, { highWaterMark: chunkBytes });
    if (method === "stream-full") {
      result = await csv.parseAndValidateOneRosterCsvFullZipStream(source);
    } else {
      for await (const issue of csv.streamOneRosterCsvFullZipDiagnostics(source)) {
        throw new Error(JSON.stringify(issue));
      }
    }
  }
  const elapsedMs = performance.now() - start;
  const peakBytes = process.resourceUsage().maxRSS * 1024;
  if (result) {
    if (result._tag === "err") throw new Error(JSON.stringify(result.error.slice(0, 3)));
    const roster = result.value.fullPackage.rosteringPackage;
    for (const [name, count] of Object.entries(counts)) {
      const key = name.slice(0, -4);
      if (
        roster[key].length !== count ||
        result.value.rosteringValidation.indexes[`${key}BySourcedId`].size !== count
      )
        throw new Error(`Unexpected record or index count in ${name}`);
    }
  }
  return { method, elapsedMs, peakBytes, baseline };
}

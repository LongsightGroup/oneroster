const csv = await import(new URL("../dist/index.js", import.meta.url));

function unwrap(result) {
  if (result._tag !== "ok") throw new Error("CSV portability check failed");
  return result.value;
}

const name = 'École, "Nord"';
async function* exportChunks(output) {
  for await (const chunk of output) yield unwrap(chunk);
}

async function checkMode(mode) {
  const modes = csv.createOneRosterManifestFileModes(["orgs.csv"], { "orgs.csv": mode });
  const lifecycle = mode === "delta" ? ["active", "2024-02-29T23:59:59.000Z"] : ["", ""];
  const files = {
    "manifest.csv": unwrap(csv.writeCsvBytes(csv.oneRosterManifestRows(modes))),
    "orgs.csv": unwrap(
      csv.writeCsv(
        [
          [
            "sourcedId",
            "status",
            "dateLastModified",
            "name",
            "type",
            "identifier",
            "parentSourcedId",
          ],
          ["org-1", ...lifecycle, name, "district", "", ""],
        ],
        { lineEnding: "\r\n" },
      ),
    ),
  };
  const input = new TextEncoder().encode(files["orgs.csv"]);
  const source = new ReadableStream({
    start(controller) {
      for (const byte of input) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  const streamed = [];
  for await (const item of csv.streamOneRosterCsvRecords("orgs.csv", mode, source)) {
    streamed.push(unwrap(item));
  }
  if (
    source.locked ||
    streamed.length !== 1 ||
    streamed[0]?.name !== name ||
    streamed[0]?.lifecycle.mode !== mode
  )
    throw new Error("CSV stream changed a record or retained the reader lock");
  async function* orgRecords() {
    for await (const item of csv.streamOneRosterCsvRecords("orgs.csv", mode, input))
      yield unwrap(item);
  }
  const records = csv.writeOneRosterCsvFullPackageZipFromRecordStreams({
    "orgs.csv": { mode, records: orgRecords },
  });
  const imported = unwrap(
    await csv.parseAndValidateOneRosterCsvFullZipStream(exportChunks(records)),
  );
  const record = imported.fullPackage.rosteringPackage.orgs[0];
  if (record?.name !== name || record.lifecycle.mode !== mode)
    throw new Error("Single-pass typed record export changed the record");

  const duplicate = csv.writeOneRosterCsvFullPackageZipFromRecordStreams({
    "orgs.csv": { mode, records: [record, record] },
  });
  const diagnostics = await Array.fromAsync(
    csv.streamOneRosterCsvFullZipDiagnostics(exportChunks(duplicate)),
  );
  if (diagnostics.length !== 1 || diagnostics[0]?.code !== "reference.duplicate_sourced_id")
    throw new Error("Streamed ZIP validation missed a duplicate record");

  const parsed = unwrap(csv.parseAndValidateOneRosterCsvFullFiles(files));
  const exported = unwrap(
    await csv.parseAndValidateOneRosterCsvFullZipStream(
      exportChunks(csv.writeOneRosterCsvFullZipStream(parsed.fullPackage)),
    ),
  );
  const exportedOrg = exported.fullPackage.rosteringPackage.orgs[0];
  if (exportedOrg?.name !== name || exportedOrg.lifecycle.mode !== mode)
    throw new Error("Streaming ZIP export changed the record");
  const bytes = unwrap(csv.writeOneRosterCsvFullZip(parsed.fullPackage));
  const roundTrip = unwrap(csv.parseAndValidateOneRosterCsvFullZip(bytes));
  const streamedZip = unwrap(
    await csv.parseAndValidateOneRosterCsvFullZipStream(new Blob([bytes]).stream()),
  );
  const streamedOrg = streamedZip.fullPackage.rosteringPackage.orgs[0];
  if (streamedOrg?.name !== name || streamedOrg.lifecycle.mode !== mode)
    throw new Error("ZIP stream changed the record");
  const org = roundTrip.fullPackage.rosteringPackage.orgs[0];
  if (org?.name !== name || org.lifecycle.mode !== mode)
    throw new Error("CSV round trip changed the record");
}
await Promise.all(["bulk", "delta"].map(checkMode));
const malformed = csv.parseCsvBytes(new Uint8Array([255]));
if (malformed._tag !== "err" || malformed.error.code !== "csv.invalid_utf8")
  throw new Error("CSV UTF-8 diagnostic changed");
// oxlint-disable-next-line eslint/no-console -- This dev-only check reports its result.
console.log("CSV Node/Deno Web API portability passed.");

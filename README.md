# OneRoster for TypeScript

Parse, validate, and write [OneRoster](https://www.1edtech.org/standards/oneroster) CSV packages. Use versioned clients and provider routes for OneRoster REST APIs.

The package targets Node.js 24 and later. It uses standard Web APIs so you can also use it with Cloudflare Workers, Hono, and browser-compatible bundlers.

## Install

```sh
pnpm add @longsightgroup/oneroster
```

## How the package is organized

| Import                           | Use when                                                 |
| -------------------------------- | -------------------------------------------------------- |
| `@longsightgroup/oneroster`      | CSV ZIP packages for rostering, gradebook, and resources |
| `@longsightgroup/oneroster/v1p2` | OneRoster 1.2 REST (normative target)                    |
| `@longsightgroup/oneroster/v1p1` | OneRoster 1.1 REST compatibility                         |

Import REST APIs from the version you need. The v1.1 and v1.2 entry points have separate types and behavior, with no cross-version fallback.

New to the REST API? Start with the [OneRoster REST guide](docs/rest.md), then use the [generated operation catalog](docs/rest-operations.md) to find every client call, HTTP path, query option, and OAuth scope.

CSV support follows the corrected OneRoster CSV Binding 1.2.1. Packages still declare
`oneroster.version,1.2` in `manifest.csv`. The 1.2.1 number identifies the CSV document
correction level, not a separate manifest or REST version.

## CSV: parse a package

`parseAndValidateOneRosterCsvFullZip` accepts ZIP bytes and returns a `Result`. A successful result contains typed records. An expected data failure contains structured diagnostics instead of throwing.

```ts
import { parseAndValidateOneRosterCsvFullZip } from "@longsightgroup/oneroster";

const result = parseAndValidateOneRosterCsvFullZip(zipBytes, {
  referenceMode: "allRows",
});

if (result._tag === "err") {
  for (const d of result.error) {
    console.error(d.code, d.fileName, d.rowNumber, d.field, d.message);
  }
} else {
  const { users, classes, enrollments } = result.value.fullPackage.rosteringPackage;
  console.log(users.length, classes.length, enrollments.length);
}
```

Round-trip a validated package back to normalized ZIP bytes:

```ts
import {
  parseAndValidateOneRosterCsvFullZip,
  writeOneRosterCsvFullZip,
} from "@longsightgroup/oneroster";

const parsed = parseAndValidateOneRosterCsvFullZip(zipBytes);
if (parsed._tag === "ok") {
  const written = writeOneRosterCsvFullZip(parsed.value.fullPackage);
}
```

For separate CSV files, use `parseAndValidateOneRosterCsvFullFiles`. Use `parseOneRosterCsvZip` when you need the lower-level ZIP parsing boundary.

## Stream a CSV file

Use `streamOneRosterCsvRecords` to read a single extracted data file. Supply its canonical filename and the mode declared in the manifest. The filename determines the TypeScript record type.

```ts
import { streamOneRosterCsvRecords } from "@longsightgroup/oneroster";

async function countUsers(body: ReadableStream<Uint8Array>) {
  let count = 0;
  for await (const row of streamOneRosterCsvRecords("users.csv", "bulk", body)) {
    if (row._tag === "err") {
      for (const d of row.error) console.error(d.code, d.rowNumber, d.field);
      continue;
    }
    if (row.value.enabledUser) count++;
  }
  return count;
}
```

For raw cells, `streamCsvRows(body, { fileName: "users.csv" })` yields a `Result` for each row including the header, with a single diagnostic on failure. Pass a string or `Uint8Array` directly, or supply chunks through a Web `ReadableStream` or a synchronous or asynchronous iterable. Use one chunk type per file. Breaking out of the loop closes the iterator and cancels an open Web stream.

The typed reader yields a diagnostic array for an invalid data row and continues with the next row. Header, CSV syntax, UTF-8, and source failures stop ingestion. Earlier rows may already have been delivered. Use full-package validation for duplicate IDs, references, and semantic rules.

## Stream a ZIP package

Pass a Web response body, an iterable or async iterable of byte chunks, or a single `Uint8Array`. For a complete import, wait for ZIP integrity checks, typed decoding, reference checks, and semantic validation before using the package.

```ts
import { parseAndValidateOneRosterCsvFullZipStream } from "@longsightgroup/oneroster";

async function readRoster(body: ReadableStream<Uint8Array>) {
  return parseAndValidateOneRosterCsvFullZipStream(body, {
    zip: { limits: { maxCompressedBytes: 10 * 1024 * 1024 } },
  });
}
```

Choose the reader according to how much of the package you need.

- `streamZipEntries(source)` yields a result for each complete root file in archive order.
- `streamOneRosterCsvZip(source)` yields a manifest followed by normalized tables in archive order. The tokenizer reads decompressed chunks directly. The reader holds the current table and any tables that arrive before the manifest.
- `parseOneRosterCsvZipStream(source)` collects normalized tables in catalog order. `parseOneRosterCsvFullZipStream(source)` also decodes typed records. Full validation retains the package and builds cross-file indexes.

Iterator results are provisional until the stream finishes. A final error invalidates earlier output. Breaking early cancels an open Web stream and skips the remaining checks.

Streaming supports standard single-disk ZIPs with stored or deflated files. Encrypted archives and ZIP64 are unsupported. The reader applies `defaultZipReadLimits` as it consumes compressed and inflated bytes, then checks file sizes and CRCs against the central directory. Override limits with `limits` on `streamZipEntries` or `zip.limits` on package readers.

### Stream validation diagnostics

Use `streamOneRosterCsvFullZipDiagnostics` to check an import without building a resolved package. Each diagnostic includes a stable code and any available file, row, and field information.

```ts
import { streamOneRosterCsvFullZipDiagnostics } from "@longsightgroup/oneroster";

async function checkRoster(body: ReadableStream<Uint8Array>) {
  let valid = true;
  for await (const issue of streamOneRosterCsvFullZipDiagnostics(body)) {
    valid = false;
    console.error(issue.code, issue.fileName, issue.rowNumber, issue.field);
  }
  return valid;
}
```

With the manifest first, the validator decodes rows as they arrive and updates sourcedId, enrollment, and role indexes incrementally. It can report duplicates, field errors, and checks against completed tables before the current file ends. Forward references keep the target ID and source row number until the target file ends, including references to later rows in the same file. Rules that need a complete group, such as duplicate primary roles, wait for the table to finish.

The diagnostics iterator keeps ID sets for membership checks and retains typed records where pending semantic rules need them. It releases indexes after their last use. Memory still grows with the number of IDs, pending relationships, and any files that precede the manifest. The full-package collector also retains all raw and typed rows for its return value.

Diagnostics arrive as checks become possible. Only a completed iteration with no diagnostics means the ZIP passed. A late archive or structural error can follow earlier findings. Use `parseAndValidateOneRosterCsvFullZipStream` for the complete package and canonical diagnostic order. Both APIs check bulk rows by default. Pass `{ referenceMode: "allRows" }` to check delta references and semantics too.

## Export a ZIP package

Use `writeOneRosterCsvFullZipStream` to write a typed package to a Web stream. Await each write so the destination controls how quickly the next chunk is produced.

```ts
import {
  writeOneRosterCsvFullZipStream,
  type OneRosterCsvFullPackage,
} from "@longsightgroup/oneroster";

async function exportRoster(pkg: OneRosterCsvFullPackage, target: WritableStream<Uint8Array>) {
  const writer = target.getWriter();
  try {
    for await (const chunk of writeOneRosterCsvFullZipStream(pkg, { lineEnding: "\r\n" })) {
      if (chunk._tag === "err") {
        await writer.abort(chunk.error);
        return chunk;
      }
      await writer.write(chunk.value);
    }
    await writer.close();
    return { _tag: "ok" } as const;
  } finally {
    writer.releaseLock();
  }
}
```

Publish the archive only after successful completion. A row or source failure can arrive after earlier chunks. Discard partial output on any error. Breaking out of the loop stops compression and closes the current input iterator or Web reader.

The writers emit the manifest first, then files in catalog order. Typed writers scan the supplied record arrays for lifecycle modes and metadata headers before encoding rows in batches. They keep the original input collections in memory and compress one file at a time. The ZIP container may differ from the synchronous writer while the extracted CSV bytes match.

| Input                    | Streaming writer                                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Normalized tables        | `writeOneRosterCsvPackageZipStream`                                                                                 |
| Typed record collections | `writeOneRosterCsvFullPackageZipFromRecordsStream`                                                                  |
| Typed profiles           | `writeOneRosterCsvRosteringZipStream`, `writeOneRosterCsvGradebookZipStream`, `writeOneRosterCsvResourcesZipStream` |
| Prepared CSV files       | `writeOneRosterCsvPackageZipFromFilesStream`, `writeOneRosterCsvPackageZipFromEntriesStream`                        |

Direct file writers accept byte arrays, Web streams, and sync or async iterables of byte chunks. The files map also accepts strings. These writers check filenames and duplicates only. Supply your own manifest and CSV content.

### Export from a database cursor or async iterable

Use `writeOneRosterCsvFullPackageZipFromRecordStreams` when records arrive once. The filename determines the record type. Declare each file’s mode and metadata columns before export so the writer can emit the manifest and headers without scanning the source.

```ts
import {
  writeOneRosterCsvFullPackageZipFromRecordStreams,
  type OneRosterCsvRecordCursor,
  type OneRosterOrgRecord,
  type OneRosterUserRecord,
} from "@longsightgroup/oneroster";

function exportRecords(
  openOrgs: () => Promise<OneRosterCsvRecordCursor<OneRosterOrgRecord>>,
  users: AsyncIterable<OneRosterUserRecord>,
) {
  return writeOneRosterCsvFullPackageZipFromRecordStreams({
    "orgs.csv": { mode: "bulk", records: openOrgs },
    "users.csv": {
      mode: "bulk",
      metadataHeaders: ["metadata.campus"],
      records: users,
    },
  });
}
```

Consume the same ZIP chunk results as in the export example above. Pass typed records from a synchronous or asynchronous iterable, or supply a factory that opens an iterable or paged cursor when the file is reached. Map database rows to the corresponding OneRoster record type in your adapter. Paged cursors implement `read(size)` and `close()`. The writer requests up to 128 records per page and stops at an empty page. It closes each opened cursor on completion, failure, or cancellation.

Omit absent tables. A declared source must yield at least one record. Metadata columns are sorted and missing values become empty cells. Undeclared metadata, a lifecycle mode mismatch, or a source failure ends the export with diagnostics. Discard partial output and use fresh sources for another export.

## REST: read roster data (1.2)

Create a client with a service base URL and an `accessTokenProvider`. Read methods encode query parameters and parse each response. Use `collectAll*` or `iterateAll*` to follow pages.

```ts
import {
  createOneRosterV1p2FilterClause,
  createOneRosterV1p2RosteringClient,
} from "@longsightgroup/oneroster/v1p2";

const filter = createOneRosterV1p2FilterClause("status", "=", "active");
if (filter._tag !== "ok") throw new Error("bad filter");

const client = createOneRosterV1p2RosteringClient({
  serviceBaseUrls: {
    rostering: "https://sis.example/ims/oneroster/rostering/v1p2",
  },
  accessTokenProvider: (scopes, signal) => yourTokenService(scopes, signal),
});

if (client._tag === "ok") {
  const page = await client.value.getAllUsers({
    query: { limit: 100, filter: filter.value },
    signal: AbortSignal.timeout(30_000),
  });

  if (page._tag === "ok") {
    for (const user of page.value.items) {
      console.log(user.sourcedId, user.givenName, user.familyName);
    }
  }

  // The caller sets limits for full traversal.
  const all = await client.value.collectAllUsers({ maxPages: 50, maxItems: 10_000 });

  // Lazy traversal uses the same link and offset rules without materializing every item.
  for await (const result of client.value.iterateAllUsers({
    maxPages: 50,
    maxItems: 10_000,
    signal: AbortSignal.timeout(30_000),
  })) {
    if (result._tag === "err") {
      console.error(result.error._tag);
      break;
    }
    processPage(result.value);
  }
}
```

TypeScript checks field projections and narrows the result. For example, pass `query: { fields: ["sourcedId", "givenName"] }` to request those fields.

Filter combination has a different return type in each version. `combineOneRosterV1p1Filters` returns the combined filter directly to maintain compatibility with the v1.1 API. `combineOneRosterV1p2Filters` returns a `Result`. Both functions accept validated clauses and an `"AND" | "OR"` join, so callers should follow the return type from their versioned import.

The 1.1 and 1.2 clients support optional read retries. A retry policy must be bounded, applies only to `GET`, observes `Retry-After`, and passes the request's abort signal to backoff waits. Without `retryPolicy`, each operation makes one request. Tests and hosts with their own clock can provide `retryClock: { nowMilliseconds }`. Other clients use the system clock.

```ts
const resilientClient = createOneRosterV1p2RosteringClient({
  serviceBaseUrls: {
    rostering: "https://sis.example/ims/oneroster/rostering/v1p2",
  },
  accessTokenProvider: (scopes, signal) => yourTokenService(scopes, signal),
  retryPolicy: {
    maxAttempts: 3,
    maxElapsedMilliseconds: 15_000,
    statusCodes: [429, 502, 503],
    retryConnectionErrors: true,
  },
});
```

## REST: pass back grades (1.2)

Gradebook writes do not require an options object. To cancel a slow request after 30 seconds, pass `{ signal: AbortSignal.timeout(30_000) }`. An `AbortSignal` is the standard Web API value that tells `fetch` when to stop a request. `POST`, `PUT`, and `DELETE` each make one authenticated request, and the client never retries writes automatically.

```ts
import { createOneRosterV1p2GradebookClient } from "@longsightgroup/oneroster/v1p2";

const client = createOneRosterV1p2GradebookClient({
  serviceBaseUrls: {
    gradebook: "https://sis.example/ims/oneroster/gradebook/v1p2",
  },
  accessTokenProvider: (scopes, signal) => yourTokenService(scopes, signal),
});

if (client._tag === "ok") {
  await client.value.putResult(result.sourcedId, result);
  const check = await client.value.getResult(result.sourcedId);
}
```

Assessment Results Profile clients use the gradebook base URL and are exported from `@longsightgroup/oneroster/v1p2`. Resources has a separate client. To build a OneRoster provider, use `createOneRosterV1p2ProviderRouter`. Supply authentication and persistence implementations; the router accepts `Request` and returns `Response`.

## REST: authorize legacy 1.1 requests

OneRoster 1.1 always requires an explicit request authorizer. Hosts can keep injecting their own implementation, or deliberately select the portable OAuth 1.0a HMAC-SHA1 helper. The helper reads no environment variables and performs no authentication probing.

```ts
import {
  createOneRosterV1p1OAuth1Authorizer,
  createOneRosterV1p1RosteringClient,
} from "@longsightgroup/oneroster/v1p1";

const authorizer = createOneRosterV1p1OAuth1Authorizer({
  credentials: {
    consumerKey: yourConsumerKey,
    consumerSecret: yourConsumerSecret,
    token: yourToken,
    tokenSecret: yourTokenSecret,
  },
});

if (authorizer._tag === "ok") {
  const client = createOneRosterV1p1RosteringClient({
    baseUrl: "https://sis.example/ims/oneroster/v1p1",
    authorizer: authorizer.value,
  });
}
```

## What's implemented

| Area                                              | Status |
| ------------------------------------------------- | ------ |
| CSV ZIP intake + manifest                         | Done   |
| Rostering, gradebook, resources CSV tables        | Done   |
| CSV write + record builders                       | Done   |
| Reference and duplicate-ID validation             | Done   |
| Official CSV Rostering reference gate (719 cases) | Done   |
| OneRoster 1.2 REST consumers                      | Done   |
| OneRoster 1.1 REST compatibility                  | Done   |
| Provider router (framework-neutral)               | Done   |
| OpenAPI parity gate (`pnpm run rest:spec-check`)  | Done   |

## Runtime dependencies

`fflate` handles ZIP containers. The shared REST transport uses Effect 4 to run authorization and fetch attempts and to schedule bounded retries for explicitly configured GET requests. Effect handles interruption and timer cleanup, so the transport can use one cancellation path across attempts and backoff without maintaining its own timer and abort listeners.

The 1.1 and 1.2 client factories build Effect layers for configuration, authorization, fetch, and transport once per client. Each client uses the dependencies supplied by its caller. Registry methods and pagination compose transport effects directly. The public methods return promises or lazy async iterators.

The transport reads and validates the final response once, outside the retry schedule. The 1.2 client recognizes both a bare status object and the provider’s `imsx_StatusInfo` envelope. The provider runs authorization, body decoding, handler dispatch, and response serialization in one Effect program.

OAuth 1.0a signing and OAuth 2 client credentials also run through Effect. The OAuth 2 provider shares active token requests by normalized scope set and caches successful tokens until the configured pre-expiry boundary. Token requests and signing failures never enter the GET retry schedule.

Effect Stream handles page traversal. Both REST versions use Effect Schema for entities, payload envelopes, queries, and filters. The 1.1 compatibility parsers ignore extra entity properties and accept timestamp offsets. The 1.2 parsers enforce strict entity shapes and UTC timestamps, and also validate discovery documents, OAuth 2 token responses, and status payloads. Validation failures return the library’s existing error codes without the rejected data.

In-memory CSV package reads and writes use synchronous Effect programs. These reads check the manifest first, then collect independent table failures in catalog order. Bidirectional Effect Schema codecs read and write all 21 CSV record types. Each row combines shared identifier, lifecycle, and metadata fields with its table’s typed columns. Invalid rows report all field errors in schema order without including the rejected values. The library’s CSV tokenizer handles quoting and tracks row and column locations.

Typed package writers and record projections use the same codecs and canonical column order. Package writers return `write.invalid_record` with the file, row, and failing field when a record cannot be encoded. This includes mismatched subject lists, blank required values, and list items containing commas. The direct cell and object projection helpers throw for invalid records.

Effect builds sourcedId indexes in table order and checks references against them. When an ID repeats within a file, validation reports each duplicate and uses the first row for subsequent checks. Full packages reuse the same rostering indexes across profiles.

In-memory full-package validation uses `Effect.validate` to collect semantic failures even when references are missing. Diagnostics list reference failures first, followed by rostering, gradebook, and resources rules in that order. Semantic checks apply to bulk rows by default. Set `referenceMode: "allRows"` to include delta rows.

In-memory CSV package APIs return synchronous `Result` values. Streaming ZIP collectors return `Promise<Result<…>>`. Effect Stream powers the ZIP and CSV async iterators and shares the incremental tokenizer with the synchronous parsers. REST callers use `AbortSignal` and `Promise<Result<…>>`. Neither dependency appears in public types.

## Development

Use Node.js 24 to match CI and the pnpm version pinned in `package.json`. Run `pnpm install` before running the checks.

```sh
pnpm run check    # format, lint, typecheck, tests
pnpm run build    # emit dist/
pnpm run test:portability # check the built CSV and REST packages on Node.js
pnpm run csv:rostering-cert-check # verify all official bulk and delta Rostering cases
pnpm run csv:benchmark # measure CSV ZIP validation throughput and peak memory
pnpm run csv:profile # capture CPU and sampled allocation profiles
```

See the [CSV validation benchmark](docs/csv-benchmark.md) for the workload, results, and options for custom sizes and ZIP ordering. The [streaming pipeline profile](docs/csv-profiling.md) compares per-row work and batching.

Conformance-oriented checks also include `pnpm run compatibility:v1p1`, `pnpm run csv:rostering-cert-check`, and `pnpm run rest:spec-check`. The CSV and REST specification checks download SHA-pinned official artifacts into ignored `.specs/`.

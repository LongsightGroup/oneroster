# CSV validation pipeline profile

## Tokenization and row normalization

The tokenizer copies contiguous field spans with a slice, joining only across escapes and chunk boundaries. For byte streams, the scanner completes the first line with the incremental decoder, then decodes complete lines in blocks of up to 16 KiB. A malformed block is read again one line at a time to preserve preceding rows and the first error. Oversized lines use the incremental decoder. The 16 KiB block size is not a row limit.

Each table creates its header layout once and copies it into an independent map per row. Package readers now return valid row events directly, avoiding a generator for each successful row. The Effect Stream event limits are unchanged.

### Validation throughput

Both builds include the reference and schema optimizations below. The new comparison used 60 fresh sequential Node v24.22.0 processes on an Apple M4 Pro with 48 GiB of RAM. Each pair read the same manifest-first bulk ZIP, rotating API order and alternating build order across rounds. Streaming used 64 KiB reads. Each import checked record and index counts or an empty diagnostics stream. Rates use data rows divided by median wall time, including local file reads. Each cell shows before → after.

| Students |    Rows | Runs per API per build |       Sync rows/s | Full stream rows/s | Diagnostics rows/s |
| -------: | ------: | ---------------------: | ----------------: | -----------------: | -----------------: |
|   10,000 |  40,804 |                      3 | 217,823 → 216,318 |  143,215 → 166,471 |  146,578 → 172,062 |
|   50,000 | 204,004 |                      4 | 223,976 → 250,730 |  153,029 → 175,740 |  157,281 → 189,269 |
|  100,000 | 408,004 |                      3 | 231,066 → 260,793 |  160,541 → 187,991 |  160,574 → 195,695 |

### Allocation profile and peak RSS

Separate V8 profiles sampled allocations at a mean interval of 64 KiB, once per build and API on the 50,000-student fixture. The tokenizer column shows direct samples in csv-tokenizer.js. Normalization shows one-roster-csv-table.js. Total allocations include all frames and reclaimed objects. These figures measure bytes allocated per data row.

| API                | Median wall ms |   Tokenizer | Normalization |         Total | Total reduction |
| ------------------ | -------------: | ----------: | ------------: | ------------: | --------------: |
| Sync               |      911 → 814 | 1,219 → 325 |     928 → 333 | 6,170 → 4,576 |           25.8% |
| Stream full        |  1,333 → 1,161 | 1,435 → 271 |      170 → 24 | 9,602 → 7,065 |           26.4% |
| Stream diagnostics |  1,297 → 1,078 | 1,444 → 283 |      171 → 16 | 9,602 → 6,896 |           28.2% |

| Students | Median peak RSS MiB, sync | Full stream | Diagnostics |
| -------: | ------------------------: | ----------: | ----------: |
|   10,000 |                 268 → 253 |   263 → 243 |   247 → 231 |
|   50,000 |                 548 → 456 |   554 → 452 |   403 → 405 |
|  100,000 |                 918 → 718 |   957 → 751 |   547 → 530 |

At 50,000 students, full streaming gained 14.8% throughput and diagnostics gained 20.3%. Peak RSS for diagnostics stayed close to 405 MiB. The smallest synchronous fixture was 0.7% slower. These valid bulk rosters have mostly short, unquoted fields. They do not characterize very long or heavily escaped fields, malformed UTF-8 recovery, or memory retained by slices of large strings.

## Schema decoding and record construction

Flat CSV tables and lifecycle fields now reuse the text parsers from their bidirectional Effect Schema codecs. A table compiles its column order and blank field layout once. Each row gets a fresh copy, and `Schema.is` checks the decoded fields before they reach the record. Valid GUID lists reuse the split array. The full decoder still handles nested subject pairs and collects every issue in schema order when a flat group fails. Invalid groups can therefore do extra work. Encoding is unchanged.

An earlier prototype added the table fields directly to the common record. That increased median synchronous peak RSS from about 543 to 614 MiB at 50,000 students. The selected version keeps the common and table groups separate until the final merge.

### Throughput

Both builds include the reference loop optimization below. The new comparison used 60 fresh sequential Node v24.22.0 processes on an Apple M4 Pro with 48 GiB of RAM. Each pair read the same manifest-first bulk ZIP, rotating API order and alternating build order across rounds. Streaming used 64 KiB reads. Each import checked record and index counts or an empty diagnostics stream. Rates use data rows divided by median wall time, including local file reads. Each cell shows before → after.

| Students |    Rows | Runs per API per build |       Sync rows/s | Full stream rows/s | Diagnostics rows/s |
| -------: | ------: | ---------------------: | ----------------: | -----------------: | -----------------: |
|   10,000 |  40,804 |                      3 | 191,971 → 197,608 |  122,894 → 135,191 |  124,920 → 138,715 |
|   50,000 | 204,004 |                      4 | 215,225 → 238,992 |  139,631 → 153,310 |  147,563 → 160,122 |
|  100,000 | 408,004 |                      3 | 209,642 → 231,972 |  146,117 → 161,082 |  148,430 → 165,232 |

### Allocation and peak memory

Separate V8 profiles sampled allocations at a mean interval of 64 KiB, once per API and build on the 50,000-student fixture. Bytes per row include reclaimed objects. The schema column sums direct samples in `SchemaAST.js`, `SchemaParser.js`, and `interpreter.js`. Some work moved into the cell module, so the all-frames column captures the net change.

| API                | Median wall ms |  Schema B/row | All frames B/row | Reduction overall |
| ------------------ | -------------: | ------------: | ---------------: | ----------------: |
| Sync               |      948 → 854 | 5,209 → 1,591 |    9,853 → 6,178 |             37.3% |
| Stream full        |  1,461 → 1,331 | 5,231 → 1,572 |   13,406 → 9,599 |             28.4% |
| Stream diagnostics |  1,382 → 1,274 | 5,369 → 1,647 |   13,379 → 9,502 |             29.0% |

| Students | Median peak RSS MiB, sync | Full stream | Diagnostics |
| -------: | ------------------------: | ----------: | ----------: |
|   10,000 |                 271 → 268 |   270 → 260 |   243 → 246 |
|   50,000 |                 542 → 546 |   570 → 556 |   405 → 385 |
|  100,000 |                 966 → 916 | 1,003 → 955 |   589 → 559 |

Peak RSS varied across processes. At 50,000 students full streaming ranged from 560–732 MiB before and 555–639 MiB after. These timings characterize valid bulk imports. They do not measure the cost of diagnostic collection on error-heavy packages.

## Reference validation before and after

The validator now prepares each reference rule once per table. Direct loops replace nested row and reference generators. Diagnostics-only validation drains a reusable buffer before processing the next row. The full collector keeps errors grouped by rule. Deferred references still resolve at table boundaries. Stream dispatch and chunk sizes are unchanged.

On an Apple M4 Pro with 48 GiB RAM and Node v24.22.0 on macOS arm64, 60 fresh processes read and validated generated manifest-first bulk ZIPs. Each size used the same file for both builds. Trials ran sequentially, alternating build order and rotating API order. Each cell shows data rows divided by median wall time, before → after, in rows/s. Streaming used 64 KiB reads.

| Students | Data rows | Runs per build per API |              Sync |       Stream full | Stream diagnostics |
| -------: | --------: | ---------------------: | ----------------: | ----------------: | -----------------: |
|   10,000 |    40,804 |                      3 | 186,158 → 189,138 | 113,662 → 130,583 |  113,424 → 130,632 |
|   50,000 |   204,004 |                      4 | 212,814 → 216,390 | 128,463 → 146,692 |  132,363 → 152,872 |
|  100,000 |   408,004 |                      3 | 206,804 → 211,697 | 129,107 → 147,679 |  135,838 → 153,155 |

At 50,000 students, full streaming gained 14.2% throughput and diagnostics gained 15.5%. Separate V8 allocation profiles sampled each build once per API at a mean interval of 64 KiB. The last two columns estimate cumulative JavaScript bytes allocated per data row, including objects already reclaimed.

| API                | Median wall ms | Median peak RSS MiB | All frames B/row | Reference module B/row |
| ------------------ | -------------: | ------------------: | ---------------: | ---------------------: |
| Sync               |      959 → 943 |           552 → 541 |   10,229 → 9,952 |               296 → 57 |
| Stream full        |  1,588 → 1,391 |           686 → 575 |  17,443 → 13,353 |             1,895 → 16 |
| Stream diagnostics |  1,541 → 1,334 |           410 → 405 |  17,626 → 13,257 |             1,882 → 10 |

Full streaming peak RSS ranged from 595–773 MiB before and 573–576 MiB after at 50,000 students. At 100,000 students the ranges overlapped (881–1,040 and 983–1,003 MiB). The allocation reduction was clearer than the change in peak memory. These fixtures exercise successful imports. Error-heavy packages may behave differently.

## Reproduce a profile

```sh
pnpm run csv:profile --students 50000
```

The command prints the output directory. Use `--out <new-directory>` to choose one. Each of the three APIs runs twice in separate Node processes, once for CPU sampling and once for allocation sampling. Open the `.cpuprofile` and `.heapprofile` files in DevTools, or read `summary.json` for the highest-weight frames and totals by file. CPU weights count samples. Heap weights estimate bytes allocated, including allocations reclaimed during the import. Source locations refer to the built JavaScript.

Use [the benchmark](csv-benchmark.md) for elapsed time and peak RSS. Profiling affects both. The measurements below used the same manifest-first bulk fixture with 50,000 students, 204,004 data rows, and 64 KiB file reads on an Apple M4 Pro running Node v24.22.0.

## Original profile before the reference changes

V8 sampled the CPU at a requested interval of 1 ms and heap allocations at a mean interval of 64 KiB. Each cell below attributes samples directly to the executing frame. Shared callers are excluded to avoid double counting. Percentages include idle and garbage collection samples. These single profiles identify areas to investigate, with limited precision for small percentages.

| CPU sample share                  |  Sync | Stream full | Stream diagnostics |
| --------------------------------- | ----: | ----------: | -----------------: |
| Effect Schema AST and parser      | 19.4% |       12.7% |              13.3% |
| Streaming validation module       |     — |        7.8% |               9.0% |
| Record reference checks           |  5.2% |        5.8% |               4.3% |
| CSV tokenizer                     |  9.2% |        4.9% |               4.5% |
| Effect Channel and Stream modules |     — |        2.1% |               1.6% |
| Garbage collection                |  9.4% |        6.9% |               6.4% |

| Estimated JS bytes allocated per row |       Sync | Stream full | Stream diagnostics |
| ------------------------------------ | ---------: | ----------: | -----------------: |
| Effect Schema AST and parser         |      3,062 |       3,144 |              3,064 |
| Effect Schema interpreter            |      2,195 |       2,242 |              2,168 |
| Streaming validation module          |          — |       2,704 |              2,960 |
| Record reference checks              |        282 |       1,870 |              1,885 |
| CSV tokenizer                        |      1,214 |       1,429 |              1,434 |
| Effect Channel and Stream modules    |          — |         630 |                632 |
| **All frames**                       | **10,292** |  **17,516** |         **17,618** |

These are cumulative allocation estimates divided by data rows. Diagnostics-only validation can allocate heavily while retaining fewer records. The streaming path allocated approximately 70% more per row than synchronous validation. Schema parsing and interpretation allocations were similar across modes. The reference checker alone allocated roughly 1.6 KB more per row when called on one record at a time.

## Earlier batching experiment before the reference changes

The current CSV scanner emits up to 64 package events per chunk. In `validationSteps`, `Stream.flatMap` constructs a separate `Stream.fromIteratorSucceed` for each event. Its limit of 32 applies to emitted diagnostics, so it does not batch input rows.

An isolated build used `Stream.chunks` before `flatMap` and one iterator per existing chunk. That iterator dispatched the manifest and delegated each subsequent event to the same `state.accept` generator. The experiment varied the event cap in `packageRows` between 16, 64 and 256. A chunk could end earlier at a ZIP piece boundary. No read waited for an entire batch to fill.

Four fresh processes per configuration and API ran sequentially with rotating configuration order and alternating API order. The table shows medians across 32 unprofiled imports. CPU time includes process user and system time across threads. The separate heap samples cover the baseline and the 64 and 256 variants.

| API         | Dispatch  | Wall ms | CPU ms |  Rows/s | Peak RSS MiB | Allocated bytes/row |
| ----------- | --------- | ------: | -----: | ------: | -----------: | ------------------: |
| Full        | Per event |   1,643 |  2,280 | 124,158 |        551.5 |              17,516 |
| Full        | Up to 16  |   1,564 |  2,338 | 130,416 |        642.9 |                   — |
| Full        | Up to 64  |   1,483 |  2,300 | 137,607 |        666.1 |              16,262 |
| Full        | Up to 256 |   1,518 |  2,273 | 134,363 |        599.4 |              16,276 |
| Diagnostics | Per event |   1,622 |  2,306 | 125,803 |        411.6 |              17,618 |
| Diagnostics | Up to 16  |   1,497 |  2,126 | 136,302 |        501.4 |                   — |
| Diagnostics | Up to 64  |   1,499 |  2,159 | 136,077 |        527.8 |              16,409 |
| Diagnostics | Up to 256 |   1,443 |  2,047 | 141,378 |        475.7 |              16,286 |

At the same 64-event cap, batching reduced the Channel and Stream share to about 42 bytes per row for full validation and 32 for diagnostics. Total allocation fell by roughly 7%. Peak RSS rose by 115–116 MiB. V8 heap growth and garbage collection timing can affect RSS, so this result alone cannot establish why the peak rose.

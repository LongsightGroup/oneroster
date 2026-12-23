# OneRoster CSV validation benchmark

These measurements predate the [follow-up benchmarks for tokenization, row normalization, schema decoding, and references](csv-profiling.md).

On this workload the synchronous API delivered the highest median throughput at all three roster sizes. For imports that need records and resolved indexes, streaming the full package used slightly more peak memory than the synchronous API. For validation alone, the diagnostics iterator used 28% less peak memory at 100,000 students with the manifest first. Moving the manifest to the end raised its median peak from 651.0 to 950.8 MiB, slightly above the synchronous peak of 910.6 MiB for the same layout.

## Results

The test machine was an Apple M4 Pro with 48 GiB of RAM, running Node v24.22.0 on macOS arm64. Each row summarizes three independent runs. Times include reading the ZIP from local storage.

| Students | Manifest | Method             | Median time |      Time range |  Rows/s | Median peak RSS |    Peak RSS range |
| -------: | -------- | ------------------ | ----------: | --------------: | ------: | --------------: | ----------------: |
|   10,000 | First    | sync               |      212 ms |      212–213 ms | 192,154 |       272.4 MiB |   271.7–272.5 MiB |
|   10,000 | First    | stream-full        |      355 ms |      354–357 ms | 114,909 |       280.7 MiB |   280.7–280.8 MiB |
|   10,000 | First    | stream-diagnostics |      354 ms |      353–355 ms | 115,287 |       262.4 MiB |   254.8–262.9 MiB |
|   50,000 | First    | sync               |      952 ms |      939–968 ms | 214,314 |       543.6 MiB |   543.5–562.4 MiB |
|   50,000 | First    | stream-full        |    1,604 ms |  1,519–1,705 ms | 127,169 |       599.9 MiB |   599.6–609.6 MiB |
|   50,000 | First    | stream-diagnostics |    1,532 ms |  1,502–1,581 ms | 133,160 |       418.1 MiB |   411.1–421.9 MiB |
|  100,000 | First    | sync               |    4,342 ms |  1,964–5,231 ms |  93,956 |       909.7 MiB |   906.4–911.2 MiB |
|  100,000 | First    | stream-full        |    5,800 ms |  3,644–7,214 ms |  70,349 |       968.9 MiB | 880.1–1,009.4 MiB |
|  100,000 | First    | stream-diagnostics |    8,731 ms |  4,658–9,504 ms |  46,729 |       651.0 MiB |   583.7–697.8 MiB |
|  100,000 | Last     | sync               |    5,052 ms | 2,930–10,185 ms |  80,765 |       910.6 MiB |   909.6–922.5 MiB |
|  100,000 | Last     | stream-full        |    7,049 ms |  3,865–8,286 ms |  57,884 |       999.7 MiB | 998.5–1,002.2 MiB |
|  100,000 | Last     | stream-diagnostics |    7,906 ms |  6,524–8,910 ms |  51,607 |       950.8 MiB |   939.6–971.8 MiB |

The packages contained 40,804, 204,004, and 408,004 data rows. The largest expanded to 24.39 MiB from a 2.07 MiB ZIP. Its timings varied substantially across runs, so use these measurements as a local baseline. The first and last manifest layouts were measured in separate batches under varying system load. Avoid attributing timing differences between batches solely to file order.

- `sync` calls `parseAndValidateOneRosterCsvFullZip`.
- `stream-full` calls `parseAndValidateOneRosterCsvFullZipStream` and retains the same full result.
- `stream-diagnostics` consumes `streamOneRosterCsvFullZipDiagnostics` to completion. Files preceding the manifest must be buffered until their lifecycle modes are available.

## Reproduce the measurements

Run from the repository root with Node 24 and pnpm.

```sh
pnpm run csv:benchmark --json /tmp/oneroster-first.json
pnpm run csv:benchmark --sizes 100000 --runs 3 --manifest-last --json /tmp/oneroster-last.json
```

The default sizes are 10,000, 50,000, and 100,000 students. Use a comma-separated list such as `--sizes 25000,75000` to change them. The optional JSON file includes the environment, generated file counts, individual timings, baseline RSS in bytes, peak RSS in bytes, and summary statistics. Temporary archives are deleted after the run. The benchmark uses the library's default ZIP size limits.

## Workload and measurement

- Each valid bulk package contains one academic session, one school, two courses, and two classes per group of up to 25 students. Each student contributes one user, one primary role, and two enrollments. Data rows exclude the manifest and headers. The generator uses synthetic values with short, repetitive fields.
- The generator runs in a separate process and writes one ZIP per size. Each timed import runs in a fresh Node process. Runs are sequential and rotate which method goes first. No warm-up import is performed.
- Timing starts after module loading and includes local file reads, decompression, parsing, validation, and any result construction. The synchronous validator uses `readFileSync`. Both streaming paths use a file stream with a 64 KiB high-water mark. The OS file cache is left enabled.
- Throughput is data rows divided by median elapsed seconds. Peak memory is the median of the process high-water marks from `process.resourceUsage().maxRSS`, converted from KiB to MiB. This includes Node, loaded modules, and native allocations. No baseline is subtracted.
- The two full-package APIs must succeed with the expected per-table record and sourcedId index counts. The diagnostics iterator must finish without emitting an issue. It does less work because it returns no package or resolved indexes.
- These measurements cover a single import at a time. Different field lengths, file order, hardware, garbage collection, and error rates can change the results.

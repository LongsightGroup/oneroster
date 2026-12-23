import * as Context from "effect/Context";
import * as Layer from "effect/Layer";
import * as Cause from "effect/Cause";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schedule from "effect/Schedule";
import * as Stream from "effect/Stream";

import { fromRestResult, isOneRosterRestAbortCause, runRestEffect } from "./effect.js";
import { err, ok, type Result } from "../result.js";
import { readRestJson } from "./json.js";
import { isPositiveBound } from "./query-schema.js";
import { hasMoreOneRosterRestPage } from "./page.js";
import {
  parseOneRosterRestRetryAfter,
  oneRosterRestRetryDelay,
  type OneRosterRestRetryClock,
  type OneRosterRestRetryPolicy,
} from "./retry.js";

import {
  snapshotOneRosterRestHeaders,
  isOneRosterRestJsonContentType,
  setOneRosterRestHeaders,
  type OneRosterRestOperation,
  type OneRosterRestQuery,
  type OneRosterRestPayloadDiagnostic,
  type OneRosterRestMechanicsConfiguration,
  type OneRosterRestMechanics,
  type OneRosterRestFetch,
  type OneRosterRestTransportRequest,
  type OneRosterRestTransportResponse,
  type OneRosterRestPage,
  type OneRosterRestCollectionRequest,
  type OneRosterRestIterationBounds,
  type OneRosterRestCollectionBounds,
} from "./transport.js";

type FetchFailure<TError> =
  | { readonly _tag: "http"; readonly response: Response }
  | { readonly _tag: "connection" | "terminal"; readonly error: TError };

/** Native operations used by the registry before converting to promises or async iterators. */
export interface TransportService<
  O extends OneRosterRestOperation,
  Q extends OneRosterRestQuery,
  E,
  D extends OneRosterRestPayloadDiagnostic,
> {
  readonly cancel: (operationId: string) => E;
  request<A>(
    input: OneRosterRestTransportRequest<O, Q, A, D>,
  ): Effect.Effect<OneRosterRestTransportResponse<A>, E>;
  requestPage<A>(
    input: OneRosterRestCollectionRequest<O, Q, A, D>,
  ): Effect.Effect<OneRosterRestPage<A>, E>;
  pages<A>(
    input: OneRosterRestCollectionRequest<O, Q, A, D> & OneRosterRestIterationBounds,
  ): Stream.Stream<OneRosterRestPage<A>, E>;
  collectAll<A>(
    input: OneRosterRestCollectionRequest<O, Q, A, D> & OneRosterRestCollectionBounds,
  ): Effect.Effect<ReadonlyArray<A>, E>;
}

type Authorize<O extends OneRosterRestOperation, E> = (input: {
  readonly request: Request;
  readonly operation: O;
  readonly signal: AbortSignal;
}) => Effect.Effect<HeadersInit, E>;

const Fetch = Context.Service<OneRosterRestFetch>("@oneroster/rest/Fetch");

/** Resolve the stateless layers once per validated client. No scoped resources escape construction. */
export function createTransportService<
  O extends OneRosterRestOperation,
  Q extends OneRosterRestQuery,
  E,
  D extends OneRosterRestPayloadDiagnostic,
>(configuration: OneRosterRestMechanicsConfiguration<O, Q, E>): TransportService<O, Q, E, D> {
  type Config = OneRosterRestMechanicsConfiguration<O, Q, E>;
  const Configuration = Context.Service<Omit<Config, "fetch" | "authorize">>(
    "@oneroster/rest/Configuration",
  );
  const Authorization = Context.Service<Authorize<O, E>>("@oneroster/rest/Authorization");
  const Transport = Context.Service<TransportService<O, Q, E, D>>("@oneroster/rest/Transport");
  const { fetch, authorize, ...policy } = configuration;
  const settings = Layer.succeed(Configuration, policy);
  const authentication = Layer.effect(
    Authorization,
    Effect.gen(function* () {
      const { errors } = yield* Configuration;
      return (input) =>
        Effect.tryPromise({
          try: () => authorize(input),
          catch: (cause) =>
            input.signal.aborted || isOneRosterRestAbortCause(cause)
              ? errors.cancellation(input.operation.operationId)
              : errors.authorization(input.operation.operationId),
        }).pipe(Effect.flatMap(fromRestResult));
    }),
  ).pipe(Layer.provideMerge(settings));
  const dependencies = Layer.merge(Layer.succeed(Fetch, fetch), authentication);
  const transport = Layer.effect(
    Transport,
    Effect.gen(function* () {
      const config = yield* Configuration;
      const send = yield* Fetch;
      const authenticate = yield* Authorization;
      return makeTransport<O, Q, E, D>(config, send, authenticate);
    }),
  ).pipe(Layer.provide(dependencies));
  return Effect.runSync(Effect.provide(Effect.service(Transport), transport));
}

/** Run a client operation with the caller's cancellation signal. */
export function runOperation<A, E>(
  program: Effect.Effect<A, E>,
  signal: AbortSignal | undefined,
  operationId: string,
  cancel: (operationId: string) => E,
) {
  return runRestEffect(program, signal ?? new AbortController().signal, () => cancel(operationId));
}

/** Convert lazy pages to the public iterator and yield a terminal failure as a result. */
export async function* iteratePages<A, E>(
  pages: Stream.Stream<OneRosterRestPage<A>, E>,
): AsyncGenerator<Result<OneRosterRestPage<A>, E>, void, void> {
  for await (const result of Stream.toAsyncIterable(Stream.result(pages))) {
    yield result._tag === "Success" ? ok(result.success) : err(result.failure);
  }
}

/** Create version-neutral request, response, pagination, and bounded traversal mechanics. */
export function createOneRosterRestMechanics<
  TOperation extends OneRosterRestOperation,
  TQuery extends OneRosterRestQuery,
  TError,
  TDiagnostic extends OneRosterRestPayloadDiagnostic = OneRosterRestPayloadDiagnostic,
>(
  configuration: OneRosterRestMechanicsConfiguration<TOperation, TQuery, TError>,
): OneRosterRestMechanics<TOperation, TQuery, TError, TDiagnostic> {
  const service = createTransportService<TOperation, TQuery, TError, TDiagnostic>(configuration);
  return {
    request: (input) =>
      runOperation(
        service.request(input),
        input.signal,
        input.operation.operationId,
        service.cancel,
      ),
    requestPage: (input) =>
      runOperation(
        service.requestPage(input),
        input.signal,
        input.operation.operationId,
        service.cancel,
      ),
    iteratePages: (input) => iteratePages(service.pages(input)),
    collectAll: (input) =>
      runOperation(
        service.collectAll(input),
        input.signal,
        input.operation.operationId,
        service.cancel,
      ),
  };
}

function makeTransport<
  TOperation extends OneRosterRestOperation,
  TQuery extends OneRosterRestQuery,
  TError,
  TDiagnostic extends OneRosterRestPayloadDiagnostic,
>(
  configuration: Omit<
    OneRosterRestMechanicsConfiguration<TOperation, TQuery, TError>,
    "fetch" | "authorize"
  >,
  send: OneRosterRestFetch,
  authorize: Authorize<TOperation, TError>,
): TransportService<TOperation, TQuery, TError, TDiagnostic> {
  const { retryPolicy, retryClock, errors } = configuration;
  const fetchResponse = (
    operation: TOperation,
    url: string,
    body: string | undefined,
    signal: AbortSignal,
  ) => {
    const startedAtMilliseconds = retryClock.nowMilliseconds();
    const attempt = Effect.gen(function* (): Effect.fn.Return<Response, FetchFailure<TError>> {
      const headers = new Headers({ Accept: "application/json" });
      if (body !== undefined) headers.set("Content-Type", "application/json");
      const init = {
        method: operation.method,
        headers,
        signal,
        ...(body === undefined ? {} : { body }),
      };
      const authRequest = yield* Effect.try({
        try: () => new Request(url, init),
        catch: (): FetchFailure<TError> => ({
          _tag: "terminal",
          error: errors.network(operation.operationId),
        }),
      });
      const authorization = yield* authorize({ request: authRequest, operation, signal }).pipe(
        Effect.mapError((error): FetchFailure<TError> => ({ _tag: "terminal", error })),
      );
      setOneRosterRestHeaders(headers, authorization);
      const response = yield* Effect.tryPromise({
        try: () => send(url, init),
        catch: (cause): FetchFailure<TError> =>
          signal.aborted || isOneRosterRestAbortCause(cause)
            ? { _tag: "terminal", error: errors.cancellation(operation.operationId) }
            : { _tag: "connection", error: errors.network(operation.operationId) },
      });
      if (
        !operation.successStatuses.includes(response.status) &&
        retryPolicy?.statusCodes.has(response.status)
      ) {
        return yield* Effect.fail({ _tag: "http", response } as const);
      }
      return response;
    });

    const program =
      retryPolicy === undefined || operation.method !== "GET"
        ? attempt
        : Effect.retry(
            attempt,
            readRetrySchedule<TError>(retryPolicy, retryClock, startedAtMilliseconds),
          );
    return program.pipe(
      Effect.catch((failure) =>
        failure._tag === "http" ? Effect.succeed(failure.response) : Effect.fail(failure.error),
      ),
    );
  };

  type RequestInput<A> = OneRosterRestTransportRequest<TOperation, TQuery, A, TDiagnostic>;
  const request = <TValue>(input: RequestInput<TValue>) =>
    Effect.gen(function* (): Effect.fn.Return<OneRosterRestTransportResponse<TValue>, TError> {
      const signal = input.signal ?? new AbortController().signal;
      const { operation } = input;
      const { operationId } = operation;
      const cancelled = () => errors.cancellation(operationId);
      if (signal.aborted) return yield* Effect.fail(cancelled());
      const url = yield* fromRestResult(
        configuration.resolveUrl(operation, input.pathParameters, input.query),
      );
      const invalidBody = () =>
        errors.payload(operationId, [{ code: "payload.invalid_value", path: "$.body" }]);
      let body: string | undefined;
      if (input.body !== undefined) {
        body = yield* Effect.try({ try: () => JSON.stringify(input.body), catch: invalidBody });
        if (body === undefined) return yield* Effect.fail(invalidBody());
      }
      // Only the fetch attempt participates in retries. Consume the final response once.
      const response = yield* fetchResponse(operation, url, body, signal);
      const headers = snapshotOneRosterRestHeaders(response.headers);
      const { status } = response;
      const contentType = response.headers.get("content-type") ?? undefined;
      if (!operation.successStatuses.includes(status)) {
        const payload = isOneRosterRestJsonContentType(contentType)
          ? yield* readRestJson(response).pipe(Effect.catch(() => Effect.succeed(undefined)))
          : undefined;
        return yield* Effect.fail(
          configuration.parseHttpError(operationId, status, headers, payload),
        );
      }
      if (
        operation.responseKind === "noContent" ||
        status === 204 ||
        configuration.skipResponseBody(operation)
      ) {
        return { status, headers };
      }
      if (!isOneRosterRestJsonContentType(contentType)) {
        return yield* Effect.fail(errors.contentType(operationId, contentType));
      }
      const json = yield* readRestJson(response).pipe(
        Effect.mapError((reason) => {
          if (reason === "syntax") return errors.json(operationId);
          return reason === "abort" || signal.aborted ? cancelled() : errors.network(operationId);
        }),
      );
      if (input.responseParser === undefined) {
        return yield* Effect.fail(
          errors.payload(operationId, [{ code: "payload.invalid_value", path: "$" }]),
        );
      }
      const data = yield* fromRestResult(input.responseParser(json, "$")).pipe(
        Effect.mapError((diagnostics) => errors.payload(operationId, diagnostics)),
      );
      return { status, headers, data };
    });

  const requestPage = <TValue>(
    input: OneRosterRestCollectionRequest<TOperation, TQuery, TValue, TDiagnostic>,
  ): Effect.Effect<OneRosterRestPage<TValue>, TError> => {
    const { operationId } = input.operation;
    return Effect.gen(function* () {
      const response = yield* request({
        operation: input.operation,
        ...(input.pathParameters === undefined ? {} : { pathParameters: input.pathParameters }),
        ...(input.query === undefined ? {} : { query: input.query }),
        responseParser: input.parsePayload,
        ...(input.signal === undefined ? {} : { signal: input.signal }),
      });
      if (response.data === undefined)
        return yield* Effect.fail(
          errors.payload(operationId, [{ code: "payload.invalid_value", path: "$" }]),
        );
      const metadata = yield* fromRestResult(
        configuration.parsePageMetadata(new Headers(response.headers), input.query, operationId),
      );
      return { items: response.data, ...metadata };
    });
  };

  type Traversal<TValue> = OneRosterRestCollectionRequest<TOperation, TQuery, TValue, TDiagnostic> &
    OneRosterRestIterationBounds;

  interface PageCursor {
    readonly query: TQuery | undefined;
    readonly pages: number;
    readonly items: number;
    readonly offset?: number;
    readonly next?: string;
  }

  const pageStream = <TValue>(
    input: Traversal<TValue>,
    iteratorSignal?: AbortSignal,
  ): Stream.Stream<OneRosterRestPage<TValue>, TError> => {
    const { operation, maxPages, maxItems } = input;
    const { operationId } = operation;
    const { collectionLimit } = configuration.errors;
    if (!isPositiveBound(maxPages)) return Stream.fail(collectionLimit(operationId, "maxPages"));
    if (maxItems !== undefined && !isPositiveBound(maxItems)) {
      return Stream.fail(collectionLimit(operationId, "maxItems"));
    }

    return Stream.suspend(() => {
      const visited = new Set<string>();
      const initial: PageCursor = { query: input.query, pages: 0, items: 0 };
      // Resolve the continuation on demand, after the previous page has been delivered.
      const resolveQuery = ({
        query,
        offset,
        next,
      }: PageCursor): Result<TQuery | undefined, TError> => {
        if (offset === undefined) return ok(query);
        if (next === undefined) return configuration.withQueryOffset(query, offset, operationId);
        if (visited.has(next)) return err(collectionLimit(operationId, "repeatedUrl"));
        visited.add(next);
        return configuration.queryFromLink(next, query, offset, operationId);
      };

      return Stream.paginate(initial, (cursor) =>
        Effect.gen(function* () {
          const query = yield* fromRestResult(resolveQuery(cursor));
          if (cursor.pages >= maxPages) {
            return yield* Effect.fail(collectionLimit(operationId, "maxPages"));
          }
          const read = requestPage({ ...input, ...(query === undefined ? {} : { query }) });
          // Async iterators have no runPromise signal. Bind cancellation only while pulling a page.
          const page = yield* iteratorSignal === undefined
            ? read
            : Effect.raceFirst(
                read,
                awaitCancellation(iteratorSignal, () => errors.cancellation(operationId)),
              );
          const items = cursor.items + page.items.length;
          if (maxItems !== undefined && items > maxItems) {
            return yield* Effect.fail(collectionLimit(operationId, "maxItems"));
          }
          const next = hasMoreOneRosterRestPage(page)
            ? Option.some<PageCursor>({
                query,
                pages: cursor.pages + 1,
                items,
                offset: page.offset + page.items.length,
                ...(page.links.next === undefined ? {} : { next: page.links.next }),
              })
            : Option.none<PageCursor>();
          return [[page], next] as const;
        }),
      );
    });
  };

  return {
    request,
    requestPage,
    pages: (input) => pageStream(input, input.signal),
    cancel: errors.cancellation,
    collectAll: (input) =>
      pageStream(input).pipe(
        Stream.map((page) => page.items),
        Stream.flattenIterable,
        Stream.runCollect,
      ),
  };
}

function awaitCancellation<E>(signal: AbortSignal, cancel: () => E): Effect.Effect<never, E> {
  return Effect.callback((resume) => {
    const abort = () => resume(Effect.fail(cancel()));
    if (signal.aborted) return abort();
    signal.addEventListener("abort", abort, { once: true });
    return Effect.sync(() => signal.removeEventListener("abort", abort));
  });
}

function readRetrySchedule<TError>(
  policy: OneRosterRestRetryPolicy,
  clock: OneRosterRestRetryClock,
  startedAtMilliseconds: number,
): Schedule.Schedule<number, FetchFailure<TError>> {
  return Schedule.fromStepWithMetadata(
    Effect.succeed(({ input, attempt }: Schedule.InputMetadata<FetchFailure<TError>>) => {
      if (
        input._tag === "terminal" ||
        (input._tag === "connection" && !policy.retryConnectionErrors)
      ) {
        return Cause.done(attempt);
      }
      const response = input._tag === "http" ? input.response : undefined;
      const delay = oneRosterRestRetryDelay({
        policy,
        clock,
        method: "GET",
        attempt,
        startedAtMilliseconds,
        retryAfterMilliseconds:
          response === undefined
            ? undefined
            : parseOneRosterRestRetryAfter(
                response.headers.get("retry-after"),
                clock.nowMilliseconds(),
              ),
      });
      if (delay === undefined) return Cause.done(attempt);
      // Only discard responses we will retry. The final error body belongs to the versioned parser.
      const body = response?.body;
      const next: [number, Duration.Duration] = [attempt, Duration.millis(delay)];
      return body == null
        ? Effect.succeed(next)
        : Effect.as(Effect.ignore(Effect.tryPromise(() => body.cancel())), next);
    }),
  );
}

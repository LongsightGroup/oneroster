import type { Result } from "../result.js";
import type { OneRosterRestPageMetadata } from "./page.js";
import type { OneRosterRestRetryClock, OneRosterRestRetryPolicy } from "./retry.js";

/** The operation shape required by the version-neutral REST mechanics. */
export interface OneRosterRestOperation {
  readonly operationId: string;
  readonly method: string;
  readonly pathParameters: ReadonlyArray<string>;
  readonly responseKind: "collection" | "singleton" | "write" | "noContent";
  readonly successStatuses: ReadonlyArray<number>;
}

/** The query shape required by the version-neutral REST mechanics. */
export interface OneRosterRestQuery<TFilter = unknown> {
  readonly limit?: number;
  readonly offset?: number;
  readonly sort?: string;
  readonly orderBy?: "asc" | "desc";
  readonly filter?: TFilter;
  readonly fields?: ReadonlyArray<string>;
}

/** A portable fetch-compatible function seam. */
export type OneRosterRestFetch = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

/** A parsed response returned by the shared REST mechanics. */
export interface OneRosterRestTransportResponse<TValue> {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly data?: TValue;
}

/** Minimum diagnostic contract required by shared REST payload handling. */
export interface OneRosterRestPayloadDiagnostic {
  readonly code: string;
  readonly path: string;
}

/** A request through the shared REST mechanics. */
export interface OneRosterRestTransportRequest<
  TOperation,
  TQuery,
  TValue,
  TDiagnostic extends OneRosterRestPayloadDiagnostic = OneRosterRestPayloadDiagnostic,
> {
  readonly operation: TOperation;
  readonly pathParameters?: Readonly<Record<string, string>>;
  readonly query?: TQuery;
  readonly body?: unknown;
  readonly responseParser?: (
    input: unknown,
    path: string,
  ) => Result<TValue, ReadonlyArray<TDiagnostic>>;
  readonly signal?: AbortSignal;
}

/** A collection request through the shared REST mechanics. */
export interface OneRosterRestCollectionRequest<
  TOperation,
  TQuery,
  TValue,
  TDiagnostic extends OneRosterRestPayloadDiagnostic = OneRosterRestPayloadDiagnostic,
> {
  readonly operation: TOperation;
  readonly pathParameters?: Readonly<Record<string, string>>;
  readonly query?: TQuery;
  readonly parsePayload: (
    input: unknown,
    path: string,
  ) => Result<ReadonlyArray<TValue>, ReadonlyArray<TDiagnostic>>;
  readonly signal?: AbortSignal;
}

/** Bounds for deterministic collection traversal. */
export interface OneRosterRestCollectionBounds {
  readonly maxPages: number;
  readonly maxItems: number;
}

/** Bounds for lazy collection traversal. */
export interface OneRosterRestIterationBounds {
  readonly maxPages: number;
  readonly maxItems?: number;
}

/** Safe response headers retained by versioned error and page adapters. */
export function snapshotOneRosterRestHeaders(headers: Headers): Readonly<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const name of ["content-type", "x-total-count", "link", "retry-after", "x-request-id"]) {
    const value = headers.get(name);
    if (value !== null) result[name] = value;
  }
  return result;
}

/** Check whether a response advertises a JSON-compatible media type. */
export function isOneRosterRestJsonContentType(contentType: string | undefined): boolean {
  if (contentType === undefined) return false;
  const mediaType = contentType.split(";", 1)[0]?.trim().toLowerCase();
  return mediaType === "application/json" || mediaType?.endsWith("+json") === true;
}

/** Merge an authorization result into a request header set. */
export function setOneRosterRestHeaders(headers: Headers, value: HeadersInit): void {
  const additions = new Headers(value);
  additions.forEach((headerValue, headerName) => headers.set(headerName, headerValue));
}

/** Version-specific failures required by the shared REST mechanics. */
export interface OneRosterRestMechanicsErrors<TError> {
  readonly cancellation: (operationId: string) => TError;
  readonly network: (operationId: string) => TError;
  readonly authorization: (operationId: string) => TError;
  readonly contentType: (operationId: string, contentType: string | undefined) => TError;
  readonly json: (operationId: string) => TError;
  readonly payload: (
    operationId: string,
    diagnostics: ReadonlyArray<{ readonly code: string; readonly path: string }>,
  ) => TError;
  readonly pagination: (operationId: string) => TError;
  readonly collectionLimit: (
    operationId: string,
    limitKind: "maxPages" | "maxItems" | "repeatedUrl",
  ) => TError;
}

/** Configuration hooks that keep version-specific URL, auth, and error policy at the seam. */
export interface OneRosterRestMechanicsConfiguration<
  TOperation extends OneRosterRestOperation,
  TQuery extends OneRosterRestQuery,
  TError,
> {
  readonly fetch: OneRosterRestFetch;
  readonly retryPolicy?: OneRosterRestRetryPolicy;
  readonly retryClock: OneRosterRestRetryClock;
  readonly resolveUrl: (
    operation: TOperation,
    pathParameters: Readonly<Record<string, string>> | undefined,
    query: TQuery | undefined,
  ) => Result<string, TError>;
  readonly authorize: (input: {
    readonly request: Request;
    readonly operation: TOperation;
    readonly signal: AbortSignal;
  }) => Promise<Result<HeadersInit, TError>>;
  readonly parseHttpError: (
    operationId: string,
    status: number,
    headers: Readonly<Record<string, string>>,
    body: unknown,
  ) => TError;
  readonly parsePageMetadata: (
    headers: Headers,
    query: TQuery | undefined,
    operationId: string,
  ) => Result<OneRosterRestPageMetadata, TError>;
  readonly withQueryOffset: (
    query: TQuery | undefined,
    offset: number,
    operationId: string,
  ) => Result<TQuery, TError>;
  readonly queryFromLink: (
    link: string,
    current: TQuery | undefined,
    fallbackOffset: number,
    operationId: string,
  ) => Result<TQuery, TError>;
  readonly skipResponseBody: (operation: TOperation) => boolean;
  readonly errors: OneRosterRestMechanicsErrors<TError>;
}

/** The common transport contract implemented by each versioned public adapter. */
export interface OneRosterRestMechanics<
  TOperation extends OneRosterRestOperation,
  TQuery extends OneRosterRestQuery,
  TError,
  TDiagnostic extends OneRosterRestPayloadDiagnostic = OneRosterRestPayloadDiagnostic,
> {
  request<TValue>(
    input: OneRosterRestTransportRequest<TOperation, TQuery, TValue, TDiagnostic>,
  ): Promise<Result<OneRosterRestTransportResponse<TValue>, TError>>;
  requestPage<TValue>(
    input: OneRosterRestCollectionRequest<TOperation, TQuery, TValue, TDiagnostic>,
  ): Promise<Result<OneRosterRestPage<TValue>, TError>>;
  iteratePages<TValue>(
    input: OneRosterRestCollectionRequest<TOperation, TQuery, TValue, TDiagnostic> &
      OneRosterRestIterationBounds,
  ): AsyncGenerator<Result<OneRosterRestPage<TValue>, TError>, void, void>;
  collectAll<TValue>(
    input: OneRosterRestCollectionRequest<TOperation, TQuery, TValue, TDiagnostic> &
      OneRosterRestCollectionBounds,
  ): Promise<Result<ReadonlyArray<TValue>, TError>>;
}

/** A page returned by the shared transport mechanics. */
export interface OneRosterRestPage<TValue> extends OneRosterRestPageMetadata {
  readonly items: ReadonlyArray<TValue>;
}

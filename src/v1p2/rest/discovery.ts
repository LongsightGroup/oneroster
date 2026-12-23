import { readRestJson } from "../../rest/json.js";
import * as Effect from "effect/Effect";
import { isObject } from "effect/Predicate";
import * as Schema from "effect/Schema";
import { fromRestResult, isOneRosterRestAbortCause, runRestEffect } from "../../rest/effect.js";
import { err, ok, type Result } from "../../result.js";
import type { OneRosterV1p2Fetch } from "./client-configuration.js";
import {
  findOneRosterV1p2Operation,
  oneRosterV1p2BasePaths,
  type OneRosterV1p2OperationMethod,
  type OneRosterV1p2Service,
} from "./operation.js";

/** HTTP methods represented by an OpenAPI operation capability. */
export type OneRosterV1p2DiscoveryOperationMethod =
  | OneRosterV1p2OperationMethod
  | "HEAD"
  | "OPTIONS"
  | "PATCH"
  | "TRACE";

/** A minimal operation capability retained from a localized OpenAPI document. */
export interface OneRosterV1p2DiscoveryOperation {
  readonly operationId: string;
  readonly method: OneRosterV1p2DiscoveryOperationMethod;
  readonly path: string;
  readonly knownOperationId?: string;
  readonly responseContentTypes: ReadonlyArray<string>;
  readonly scopes: ReadonlyArray<string>;
}

/** Minimal immutable OneRoster service capabilities from OpenAPI discovery. */
export interface OneRosterV1p2DiscoveryCapabilities {
  readonly _tag: "OneRosterV1p2DiscoveryCapabilities";
  readonly service: OneRosterV1p2Service;
  readonly title: string;
  readonly version: string;
  readonly serverBaseUrls: ReadonlyArray<string>;
  readonly operations: ReadonlyArray<OneRosterV1p2DiscoveryOperation>;
  readonly tokenEndpoint: string;
  readonly scopes: ReadonlyArray<string>;
}

/** The two published OneRoster 1.2 discovery filename conventions. */
export type OneRosterV1p2DiscoveryNamingConvention = "binding" | "conformance";

/** Safe discovery-reader failures that never retain source JSON or response bodies. */
export interface OneRosterV1p2DiscoveryError {
  readonly _tag: "OneRosterV1p2DiscoveryError";
  readonly code:
    | "invalid_url"
    | "cancelled"
    | "network_failure"
    | "http_failure"
    | "malformed_json"
    | "invalid_document"
    | "wrong_service"
    | "missing_oauth";
  readonly status?: number;
  readonly message: string;
}

/** Inputs for the primary explicit discovery URL integration path. */
export interface OneRosterV1p2DiscoveryReadOptions {
  readonly discoveryUrl: string;
  readonly service: OneRosterV1p2Service;
  readonly fetch: OneRosterV1p2Fetch;
  readonly signal?: AbortSignal;
}

/** Build a discovery URL using a documented filename convention, without fallback probing. */
export interface OneRosterV1p2DiscoveryConventionUrlInput {
  readonly origin: string;
  readonly service: OneRosterV1p2Service;
  readonly convention: OneRosterV1p2DiscoveryNamingConvention;
}

/** Build a discovery URL using an exact caller-supplied filename. */
export interface OneRosterV1p2DiscoveryExactFilenameUrlInput {
  readonly origin: string;
  readonly service: OneRosterV1p2Service;
  readonly filename: string;
}

/** A URL-builder input with an explicit naming choice. */
export type OneRosterV1p2DiscoveryUrlInput =
  | OneRosterV1p2DiscoveryConventionUrlInput
  | OneRosterV1p2DiscoveryExactFilenameUrlInput;

const bindingFileNames: Readonly<Record<OneRosterV1p2Service, string>> = {
  // OR 1.2 REST binding documents, section 2.5 Service Discovery.
  rostering: "onerosterv1p2rostersservice_openapi3_v1p0.json",
  gradebook: "onerosterv1p2gradebookservice_openapi3_v1p0.json",
  resources: "onerosterv1p2resourcesservice_openapi3_v1p0.json",
};

const conformanceFileNames: Readonly<Record<OneRosterV1p2Service, string>> = {
  // OR 1.2 Conformance and Certification Guide, localized discovery filenames.
  rostering: "imsorv1p2_rostering_openapi3_v1p0.json",
  gradebook: "imsorv1p2_gradebook_openapi3_v1p0.json",
  resources: "imsorv1p2_resources_openapi3_v1p0.json",
};

/**
 * Build the exact localized discovery URL. The caller must choose a filename
 * convention because the binding and conformance documents publish different
 * names; this function never probes or falls back to another convention.
 */
export function buildOneRosterV1p2DiscoveryUrl(
  input: OneRosterV1p2DiscoveryUrlInput,
): Result<string, OneRosterV1p2DiscoveryError> {
  if (!isOrigin(input.origin)) return err(discoveryError("invalid_url"));
  const filename =
    "convention" in input ? fileNameFor(input.service, input.convention) : input.filename;
  if (filename === undefined || !isSafeDiscoveryFileName(filename)) {
    return err(discoveryError("invalid_url"));
  }
  const url = new URL(input.origin);
  url.pathname = `${url.pathname.replace(/\/$/, "")}${oneRosterV1p2BasePaths[input.service]}/discovery/${filename}`;
  url.search = "";
  url.hash = "";
  return ok(url.toString());
}

/** Read and validate a localized OpenAPI 3 OneRoster service discovery document. */
export async function readOneRosterV1p2Discovery(
  options: OneRosterV1p2DiscoveryReadOptions,
): Promise<Result<OneRosterV1p2DiscoveryCapabilities, OneRosterV1p2DiscoveryError>> {
  if (!isHttpsUrl(options.discoveryUrl) || typeof options.fetch !== "function") {
    return err(discoveryError("invalid_url"));
  }
  const signal = options.signal ?? new AbortController().signal;
  const read = Effect.gen(function* () {
    const response = yield* Effect.tryPromise({
      try: () =>
        options.fetch(options.discoveryUrl, options.signal === undefined ? undefined : { signal }),
      catch: discoveryNetworkError,
    });
    if (!response.ok) {
      return yield* Effect.fail({ ...discoveryError("http_failure"), status: response.status });
    }
    const document = yield* readRestJson(response).pipe(
      Effect.mapError((reason) => {
        if (reason === "syntax") return discoveryError("malformed_json");
        return discoveryError(reason === "abort" ? "cancelled" : "network_failure");
      }),
    );
    return yield* fromRestResult(parseDiscoveryDocument(document, options.service));
  });
  return runRestEffect(read, signal, () => discoveryError("cancelled"));
}

function discoveryNetworkError(cause: unknown): OneRosterV1p2DiscoveryError {
  return discoveryError(isOneRosterRestAbortCause(cause) ? "cancelled" : "network_failure");
}

/** Report capability gaps without mutating transport configuration. */
export interface OneRosterV1p2CapabilityGapReport {
  readonly _tag: "OneRosterV1p2CapabilityGapReport";
  readonly missingOperationIds: ReadonlyArray<string>;
  readonly missingScopes: ReadonlyArray<string>;
  readonly extraOperationIds: ReadonlyArray<string>;
}

/** Compare required operations/scopes against one discovered service subset. */
export function checkOneRosterV1p2DiscoveryCapabilities(
  capabilities: OneRosterV1p2DiscoveryCapabilities,
  requiredOperationIds: ReadonlyArray<string>,
  requiredScopes: ReadonlyArray<string>,
): OneRosterV1p2CapabilityGapReport {
  const operationIds = new Set(capabilities.operations.map((operation) => operation.operationId));
  const scopes = new Set(capabilities.scopes);
  const requiredOperations = uniqueSorted(requiredOperationIds);
  const requiredScopeValues = uniqueSorted(requiredScopes);
  const discoveredOperationIds = uniqueSorted(
    capabilities.operations.map((operation) => operation.operationId),
  );
  return {
    _tag: "OneRosterV1p2CapabilityGapReport",
    missingOperationIds: requiredOperations.filter((operationId) => !operationIds.has(operationId)),
    missingScopes: requiredScopeValues.filter((scope) => !scopes.has(scope)),
    extraOperationIds: discoveredOperationIds.filter(
      (operationId) => !requiredOperations.includes(operationId),
    ),
  };
}

// Validate sections separately to preserve the public error for each failure.
const isDiscoveryDocument = Schema.is(
  Schema.Struct({
    openapi: Schema.String.check(Schema.isStartingWith("3.")),
    info: Schema.Struct({ title: Schema.NonEmptyString, version: Schema.NonEmptyString }),
    servers: Schema.optionalKey(Schema.Unknown),
    components: Schema.optionalKey(Schema.Unknown),
    paths: Schema.optionalKey(Schema.Unknown),
    security: Schema.optionalKey(Schema.Unknown),
  }),
);

const isServerList = Schema.is(
  Schema.NonEmptyArray(
    Schema.Struct({
      url: Schema.String,
      variables: Schema.optionalKey(Schema.Unknown),
    }),
  ),
);

const isOAuthScheme = Schema.is(
  Schema.Struct({
    type: Schema.Literal("oauth2"),
    flows: Schema.Struct({
      clientCredentials: Schema.Struct({
        tokenUrl: Schema.String,
        scopes: Schema.Record(Schema.String, Schema.String),
      }),
    }),
  }),
);

const isOperation = Schema.is(
  Schema.Struct({
    operationId: Schema.NonEmptyString,
    responses: Schema.optionalKey(Schema.Unknown),
    security: Schema.optionalKey(Schema.Unknown),
  }),
);

function parseDiscoveryDocument(
  input: unknown,
  service: OneRosterV1p2Service,
): Result<OneRosterV1p2DiscoveryCapabilities, OneRosterV1p2DiscoveryError> {
  if (!isDiscoveryDocument(input)) return err(discoveryError("invalid_document"));
  const { title, version } = input.info;
  const servers = parseServers(input.servers, service);
  if (servers === undefined) return err(discoveryError("wrong_service"));
  const oauth = parseOAuth(input.components);
  if (oauth === undefined) return err(discoveryError("missing_oauth"));
  const operations = parseOperations(input.paths, input.security, oauth.schemeName);
  if (operations === undefined) return err(discoveryError("invalid_document"));
  return ok({
    _tag: "OneRosterV1p2DiscoveryCapabilities",
    service,
    title,
    version,
    serverBaseUrls: servers,
    operations,
    tokenEndpoint: oauth.tokenEndpoint,
    scopes: oauth.scopes,
  });
}

function parseServers(
  input: unknown,
  service: OneRosterV1p2Service,
): ReadonlyArray<string> | undefined {
  if (!isServerList(input)) return undefined;
  const expectedRoot = oneRosterV1p2BasePaths[service];
  for (const server of input) {
    if (!isServerUrl(server.url) || !serverContainsRoot(server, expectedRoot)) return undefined;
  }
  return input.map((server) => server.url);
}

function parseOAuth(components: unknown) {
  if (!isObject(components) || !isObject(components["securitySchemes"])) return undefined;
  for (const [schemeName, scheme] of Object.entries(components["securitySchemes"])) {
    if (!isOAuthScheme(scheme)) continue;
    const { tokenUrl, scopes } = scheme.flows.clientCredentials;
    if (isHttpsUrl(tokenUrl)) {
      return { tokenEndpoint: tokenUrl, scopes: Object.keys(scopes).toSorted(), schemeName };
    }
  }
  return undefined;
}

function parseOperations(
  input: unknown,
  globalSecurity: unknown,
  oauthSchemeName: string,
): ReadonlyArray<OneRosterV1p2DiscoveryOperation> | undefined {
  const paths = asRecord(input);
  if (paths === undefined) return undefined;
  const result: Array<OneRosterV1p2DiscoveryOperation> = [];
  for (const [path, pathItemValue] of Object.entries(paths)) {
    const pathItem = asRecord(pathItemValue);
    if (pathItem === undefined || !path.startsWith("/")) return undefined;
    for (const [methodName, operationValue] of Object.entries(pathItem)) {
      if (
        methodName === "$ref" ||
        methodName === "parameters" ||
        methodName === "summary" ||
        methodName === "description" ||
        methodName === "servers" ||
        methodName.startsWith("x-")
      )
        continue;
      const method = discoveryMethod(methodName);
      if (method === undefined) return undefined;
      if (!isOperation(operationValue)) return undefined;
      const { operationId, responses, security } = operationValue;
      const known = findOneRosterV1p2Operation(operationId);
      if (known !== undefined && (known.method !== method || known.path !== path)) return undefined;
      result.push({
        operationId,
        method,
        path,
        ...(known === undefined ? {} : { knownOperationId: known.operationId }),
        responseContentTypes: parseResponseContentTypes(responses),
        scopes: parseOperationScopes(security ?? globalSecurity, oauthSchemeName),
      });
    }
  }
  return result;
}

function parseResponseContentTypes(input: unknown): ReadonlyArray<string> {
  const responses = asRecord(input);
  if (responses === undefined) return [];
  const contentTypes = new Set<string>();
  for (const responseValue of Object.values(responses)) {
    const response = asRecord(responseValue);
    const content = asRecord(response?.["content"]);
    if (content === undefined) continue;
    for (const contentType of Object.keys(content)) contentTypes.add(contentType);
  }
  return [...contentTypes].toSorted();
}

function parseOperationScopes(input: unknown, oauthSchemeName: string): ReadonlyArray<string> {
  if (!Array.isArray(input)) return [];
  const scopes = new Set<string>();
  for (const requirementValue of input) {
    const requirement = asRecord(requirementValue);
    if (requirement === undefined) continue;
    const values = requirement[oauthSchemeName];
    if (!Array.isArray(values)) continue;
    for (const scope of values) if (typeof scope === "string") scopes.add(scope);
  }
  return [...scopes].toSorted();
}

function fileNameFor(
  service: OneRosterV1p2Service,
  convention: OneRosterV1p2DiscoveryNamingConvention,
): string {
  return convention === "binding" ? bindingFileNames[service] : conformanceFileNames[service];
}

function isOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.username === "" &&
      url.password === "" &&
      url.search === "" &&
      url.hash === ""
    );
  } catch {
    return false;
  }
}

function isHttpsUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.username === "" && url.password === "";
  } catch {
    return false;
  }
}

function isServerUrl(value: string): boolean {
  if (value.includes(" ")) return false;
  const substituted = value.replace(/\{[^}]+\}/g, "example.invalid");
  return isHttpsUrl(substituted);
}

function serverContainsRoot(
  server: { readonly url: string; readonly variables?: unknown },
  expectedRoot: string,
): boolean {
  if (server.url.includes(expectedRoot)) return true;
  const variables = asRecord(server.variables);
  if (variables === undefined) return false;
  return Object.values(variables).some((value) => {
    const variable = asRecord(value);
    const candidates = [
      variable?.["default"],
      ...(Array.isArray(variable?.["enum"]) ? variable["enum"] : []),
    ];
    return candidates.some((candidate) => candidate === expectedRoot);
  });
}

function discoveryMethod(value: string): OneRosterV1p2DiscoveryOperationMethod | undefined {
  switch (value.toUpperCase()) {
    case "GET":
      return "GET";
    case "POST":
      return "POST";
    case "PUT":
      return "PUT";
    case "DELETE":
      return "DELETE";
    case "HEAD":
      return "HEAD";
    case "OPTIONS":
      return "OPTIONS";
    case "PATCH":
      return "PATCH";
    case "TRACE":
      return "TRACE";
    default:
      return undefined;
  }
}

function asRecord(input: unknown): Readonly<Record<string, unknown>> | undefined {
  return isObject(input) ? input : undefined;
}

function uniqueSorted(values: ReadonlyArray<string>): Array<string> {
  return [...new Set(values)].toSorted();
}

function isSafeDiscoveryFileName(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9._-]+\.json$/.test(value);
}

function discoveryError(code: OneRosterV1p2DiscoveryError["code"]): OneRosterV1p2DiscoveryError {
  const messages: Readonly<Record<OneRosterV1p2DiscoveryError["code"], string>> = {
    invalid_url: "The OneRoster discovery URL is invalid.",
    cancelled: "The OneRoster discovery request was cancelled.",
    network_failure: "The OneRoster discovery request could not be completed.",
    http_failure: "The OneRoster discovery endpoint returned a non-success HTTP status.",
    malformed_json: "The OneRoster discovery response was not valid JSON.",
    invalid_document: "The OneRoster discovery document is not a supported OpenAPI 3 document.",
    wrong_service: "The OneRoster discovery document does not identify the selected service root.",
    missing_oauth: "The OneRoster discovery document does not declare OAuth 2 client credentials.",
  };
  return { _tag: "OneRosterV1p2DiscoveryError", code, message: messages[code] };
}

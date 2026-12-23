import { parseRestJson } from "../../rest/json.js";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { fromRestResult, isOneRosterRestAbortCause, runRestEffect } from "../../rest/effect.js";
import { err, ok, type Result } from "../../result.js";
import {
  createOneRosterV1p2AccessToken,
  type OneRosterV1p2AccessToken,
  type OneRosterV1p2AccessTokenProvider,
  type OneRosterV1p2AuthenticationError,
} from "./access-token.js";
import type { OneRosterV1p2Fetch } from "./client-configuration.js";

/** Standard OAuth 2 client authentication methods supported by this portable provider. */
export type OneRosterV1p2OAuth2ClientAuthentication = "client_secret_basic" | "client_secret_post";

/** Host-owned inputs for an OAuth 2 client-credentials provider. */
export interface OneRosterV1p2OAuth2ClientCredentialsOptions {
  readonly tokenEndpoint: string;
  readonly clientId: string;
  readonly clientSecret: string;
  readonly clientAuthentication: OneRosterV1p2OAuth2ClientAuthentication;
  readonly scopes: ReadonlyArray<string>;
  readonly fetch: OneRosterV1p2Fetch;
  readonly clock?: () => number;
  readonly expirationSkewSeconds?: number;
}

interface CachedAccessToken {
  readonly token: OneRosterV1p2AccessToken;
  readonly safeUntil: number;
}

// A guard keeps the rejected token and any schema issues out of the public error.
const isTokenResponse = Schema.is(
  Schema.Struct({
    access_token: Schema.NonEmptyString,
    token_type: Schema.String.check(Schema.makeFilter((value) => value.toLowerCase() === "bearer")),
    expires_in: Schema.Int.check(Schema.isGreaterThan(0)),
    scope: Schema.optionalKey(Schema.String),
  }),
);

/**
 * Create a Web-API-only OAuth 2 client-credentials provider.
 *
 * Client credentials remain owned by the host application and are never read
 * from environment variables, browser storage, or other global state. This
 * provider must not be embedded in browser-delivered code with a secret.
 */
export function createOneRosterV1p2OAuth2ClientCredentialsProvider(
  options: OneRosterV1p2OAuth2ClientCredentialsOptions,
): Result<OneRosterV1p2AccessTokenProvider, OneRosterV1p2AuthenticationError> {
  const configuration = validateOptions(options);
  if (configuration._tag === "err") return configuration;
  const configured = configuration.value;
  const clock = configured.clock ?? Date.now;
  const expirationSkewSeconds = configured.expirationSkewSeconds ?? 60;
  const cache = new Map<string, CachedAccessToken>();
  const inFlight = new Map<
    string,
    Effect.Effect<OneRosterV1p2AccessToken, OneRosterV1p2AuthenticationError>
  >();
  const now = Effect.try({ try: clock, catch: () => authenticationError("token_failed") });

  const acquire = (requestedScopes: ReadonlyArray<string>) =>
    Effect.gen(function* () {
      const scopes = normalizeRequestedScopes(requestedScopes, configured.scopes);
      if (scopes === undefined)
        return yield* Effect.fail(authenticationError("invalid_configuration"));
      const key = scopes.join("\u001f");
      const cached = cache.get(key);
      if (cached !== undefined && cached.safeUntil > (yield* now)) return cached.token;
      const current = inFlight.get(key);
      if (current !== undefined) return yield* current;

      // Share only the active request. Expiration is determined by the issuer and the host clock.
      const refresh = Effect.gen(function* () {
        const { token, expiresInSeconds } = yield* fetchAccessToken(configured, scopes);
        const safeUntil =
          (yield* now) + Math.max(0, expiresInSeconds - expirationSkewSeconds) * 1000;
        cache.set(key, { token, safeUntil });
        return token;
      });
      const shared = yield* Effect.cached(
        Effect.ensuring(
          refresh,
          Effect.sync(() => {
            inFlight.delete(key);
          }),
        ),
      );
      inFlight.set(key, shared);
      return yield* shared;
    });
  return ok((scopes, signal) =>
    runRestEffect(acquire(scopes), signal, () => authenticationError("cancelled")),
  );
}

function validateOptions(
  options: OneRosterV1p2OAuth2ClientCredentialsOptions,
): Result<OneRosterV1p2OAuth2ClientCredentialsOptions, OneRosterV1p2AuthenticationError> {
  if (
    !isHttpsUrl(options.tokenEndpoint) ||
    options.clientId.length === 0 ||
    options.clientSecret.length === 0 ||
    /[\r\n]/.test(options.clientId) ||
    /[\r\n]/.test(options.clientSecret) ||
    (options.clientAuthentication !== "client_secret_basic" &&
      options.clientAuthentication !== "client_secret_post") ||
    typeof options.fetch !== "function"
  ) {
    return err(authenticationError("invalid_configuration"));
  }
  const scopes = normalizeScopeList(options.scopes);
  if (scopes === undefined || scopes.length === 0)
    return err(authenticationError("invalid_configuration"));
  const skew = options.expirationSkewSeconds;
  if (skew !== undefined && (!Number.isSafeInteger(skew) || skew < 0)) {
    return err(authenticationError("invalid_configuration"));
  }
  return ok({ ...options, scopes });
}

function fetchAccessToken(
  options: OneRosterV1p2OAuth2ClientCredentialsOptions,
  scopes: ReadonlyArray<string>,
) {
  return Effect.gen(function* () {
    const form = new URLSearchParams({ grant_type: "client_credentials", scope: scopes.join(" ") });
    const headers = new Headers({
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    });
    if (options.clientAuthentication === "client_secret_basic") {
      headers.set(
        "Authorization",
        `Basic ${encodeBasicCredentials(options.clientId, options.clientSecret)}`,
      );
    } else {
      form.set("client_id", options.clientId);
      form.set("client_secret", options.clientSecret);
    }
    const { accepted, text } = yield* Effect.tryPromise({
      try: async (signal) => {
        const response = await options.fetch(options.tokenEndpoint, {
          method: "POST",
          headers,
          body: form.toString(),
          signal,
        });
        return { accepted: response.ok, text: await response.text() };
      },
      catch: (cause) =>
        authenticationError(isOneRosterRestAbortCause(cause) ? "cancelled" : "token_failed"),
    });
    if (!accepted) return yield* Effect.fail(authenticationError("token_failed"));
    const body = yield* parseRestJson(text).pipe(
      Effect.mapError(() => authenticationError("token_invalid")),
    );
    if (!isTokenResponse(body)) return yield* Effect.fail(authenticationError("token_invalid"));
    if (body.scope !== undefined) {
      const granted = new Set(body.scope.split(/\s+/));
      if (scopes.some((scope) => !granted.has(scope))) {
        return yield* Effect.fail(authenticationError("token_invalid"));
      }
    }
    const token = yield* fromRestResult(createOneRosterV1p2AccessToken(body.access_token));
    return { token, expiresInSeconds: body.expires_in };
  });
}

function normalizeRequestedScopes(
  requestedScopes: ReadonlyArray<string>,
  configuredScopes: ReadonlyArray<string>,
): ReadonlyArray<string> | undefined {
  const candidate = requestedScopes.length === 0 ? configuredScopes : requestedScopes;
  const normalized = normalizeScopeList(candidate);
  if (normalized === undefined || normalized.some((scope) => !configuredScopes.includes(scope)))
    return undefined;
  return normalized;
}

function normalizeScopeList(values: ReadonlyArray<string>): Array<string> | undefined {
  if (values.some((value) => typeof value !== "string" || value.length === 0 || /\s/.test(value))) {
    return undefined;
  }
  return [...new Set(values)].toSorted();
}

function encodeBasicCredentials(clientId: string, clientSecret: string): string {
  const bytes = new TextEncoder().encode(`${clientId}:${clientSecret}`);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.username === "" && url.password === "";
  } catch {
    return false;
  }
}

function authenticationError(
  code: OneRosterV1p2AuthenticationError["code"],
): OneRosterV1p2AuthenticationError {
  const messages: Readonly<Record<OneRosterV1p2AuthenticationError["code"], string>> = {
    invalid_configuration: "The OAuth client-credentials configuration is invalid.",
    token_failed: "The OAuth access token could not be acquired.",
    token_invalid: "The OAuth access-token response is invalid.",
    cancelled: "The OAuth access-token request was cancelled.",
  };
  return { _tag: "OneRosterV1p2AuthenticationError", code, message: messages[code] };
}

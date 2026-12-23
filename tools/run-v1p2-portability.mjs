const {
  buildOneRosterV1p2ProviderDiscoveryDocument,
  readOneRosterV1p2Discovery,
  createOneRosterV1p2OAuth2ClientCredentialsProvider,
  findOneRosterV1p2Operation,
  parseOneRosterV1p2User,
  parseOneRosterV1p2Result,
  createOneRosterV1p2ProviderRouter,
  createOneRosterV1p2ResourcesClient,
} = await import(new URL("../dist/v1p2/index.js", import.meta.url));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const user = {
  sourcedId: "portable-user",
  status: "active",
  dateLastModified: "2025-01-01T00:00:00+00:00",
  enabledUser: "true",
  givenName: "Example",
  familyName: "Learner",
  roles: [
    {
      roleType: "primary",
      role: "student",
      org: { href: "https://sis.example/orgs/1", sourcedId: "1", type: "org" },
    },
  ],
};
const parsedUser = parseOneRosterV1p2User(user);
assert(
  parsedUser._tag === "ok" && parsedUser.value.dateLastModified === "2025-01-01T00:00:00.000Z",
  "user timestamp normalization failed",
);
const invalidUser = parseOneRosterV1p2User({
  ...user,
  roles: [{ ...user.roles[0], beginDate: "2025-02-30" }],
});
assert(
  invalidUser._tag === "err" && invalidUser.error[0]?.path === "$.roles[0].beginDate",
  "user diagnostic path failed",
);

const grade = parseOneRosterV1p2Result({
  sourcedId: "portable-result",
  status: "active",
  dateLastModified: user.dateLastModified,
  lineItem: { href: "https://sis.example/lineItems/1", sourcedId: "1", type: "lineItem" },
  student: { href: "https://sis.example/users/1", sourcedId: user.sourcedId, type: "user" },
  scoreDate: "2025-01-01",
  scoreStatus: "fully graded",
  score: 0,
  learningObjectiveSet: [
    {
      source: "case",
      learningObjectiveResults: [{ learningObjectiveId: "objective-1", score: 0 }],
    },
  ],
});
assert(
  grade._tag === "ok" &&
    grade.value.score === 0 &&
    grade.value.learningObjectiveSet?.[0]?.learningObjectiveResults[0]?.score === 0,
  "gradebook zero score failed",
);

const operation = findOneRosterV1p2Operation("getAllResources");
assert(operation !== undefined, "missing resources operation");
const provider = createOneRosterV1p2OAuth2ClientCredentialsProvider({
  tokenEndpoint: "https://auth.example/token",
  clientId: "portable-client",
  clientSecret: "portable-secret",
  clientAuthentication: "client_secret_basic",
  scopes: operation.requiredScopes,
  fetch: async (_input, init) => {
    assert(init.method === "POST", "token method failed");
    assert(
      new Headers(init.headers).get("authorization")?.startsWith("Basic "),
      "client authentication failed",
    );
    return Response.json({
      access_token: "portability-token",
      token_type: "Bearer",
      expires_in: 300,
    });
  },
});
assert(provider._tag === "ok", "token provider construction failed");
let fetchCalls = 0;
let requestedUrl = "";
const client = createOneRosterV1p2ResourcesClient({
  serviceBaseUrls: { resources: "https://sis.example/ims/oneroster/resources/v1p2" },
  accessTokenProvider: provider.value,
  fetch: async (input, init) => {
    assert(
      new Headers(init.headers).get("authorization") === "Bearer portability-token",
      "bearer authorization failed",
    );
    fetchCalls += 1;
    requestedUrl = typeof input === "string" ? input : input.url;
    return new Response(
      JSON.stringify({
        resources: [
          {
            sourcedId: "resource-example",
            status: "active",
            dateLastModified: "2025-01-01T00:00:00Z",
            vendorResourceId: "vendor-example",
            title: "Example",
          },
        ],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  },
});
assert(client._tag === "ok", "client construction failed");
const page = await client.value.getAllResources({ query: { fields: ["title"] } });
assert(page._tag === "ok" && page.value.items[0]?.title === "Example", "client response failed");
assert(requestedUrl.includes("fields=title"), "query serialization failed");

const controller = new AbortController();
controller.abort();
const cancelled = await client.value.getAllResources({ signal: controller.signal });
assert(
  cancelled._tag === "err" && cancelled.error._tag === "OneRosterV1p2CancellationError",
  "abort failed",
);
assert(fetchCalls === 1, "abort invoked fetch");

const pages = client.value.iterateAllResources({ maxPages: 2 });
assert(fetchCalls === 1, "iterator fetched before the first pull");
for await (const result of pages) {
  assert(
    result._tag === "ok" && result.value.items[0]?.title === "Example",
    "page iteration failed",
  );
  break;
}
assert(fetchCalls === 2, "iterator did not stop after the first page");

const services = {
  resources: {
    getAllResources: async () => ({
      _tag: "ok",
      value: { kind: "collection", page: { items: [], limit: 20, offset: 0 } },
    }),
  },
};
const discovery = buildOneRosterV1p2ProviderDiscoveryDocument({
  service: "resources",
  publicServerUrl: "https://api.example",
  tokenUrl: "https://auth.example/token",
  advertisedScopes: operation.requiredScopes,
  services,
});
assert(discovery._tag === "ok", "provider discovery generation failed");
const capabilities = await readOneRosterV1p2Discovery({
  discoveryUrl: "https://api.example/ims/oneroster/resources/v1p2/discovery.json",
  service: "resources",
  fetch: async () => Response.json(discovery.value),
});
assert(
  capabilities._tag === "ok" &&
    capabilities.value.operations[0]?.knownOperationId === operation.operationId,
  "discovery round trip failed",
);
const router = createOneRosterV1p2ProviderRouter({
  services,
  authorize: async () => ({ _tag: "ok", value: { subject: "portable-principal", scopes: [] } }),
});
assert(router._tag === "ok", "router construction failed");
const response = await router.value.handle(
  new Request("https://api.example/ims/oneroster/resources/v1p2/resources"),
);
assert(response.status === 200, "provider response failed");
const body = await response.json();
assert(Array.isArray(body.resources) && body.resources.length === 0, "provider JSON failed");

// oxlint-disable-next-line eslint/no-console -- SAFETY: this dev-only runtime lane reports its result.
console.log("Node/Deno Web API portability passed.");

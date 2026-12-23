import type {
  OneRosterV1p1Category,
  OneRosterV1p1GradebookClient,
  OneRosterV1p1RosteringClient,
} from "../src/v1p1/index.js";

/** Compile-time coverage for the registry-derived v1.1 Rostering client. */
export async function v1p1RosteringClientUsageExample(client: OneRosterV1p1RosteringClient) {
  const page = await client.getClassesForSchool("school-example", {
    query: { limit: 100 },
  });
  if (page._tag === "err") return undefined;
  const firstClass = page.value.items[0];
  const singleton = await client.getClass("class-example");
  if (singleton._tag === "err") return undefined;
  const collected = await client.collectAllUsers({ maxPages: 2, maxItems: 10 });
  if (collected._tag === "err") return undefined;
  return { firstClass, matchedClass: singleton.value, users: collected.value };
}

/** Compile-time coverage for the registry-derived v1.1 Gradebook client. */
export async function v1p1GradebookClientUsageExample(
  client: OneRosterV1p1GradebookClient,
  category: OneRosterV1p1Category,
) {
  const page = await client.getLineItemsForClass("class-example");
  if (page._tag === "err") return undefined;
  const written = await client.putCategory("category-example", category);
  if (written._tag === "err") return undefined;
  return { lineItems: page.value.items, receipt: written.value };
}

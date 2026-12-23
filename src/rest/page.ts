import { isNonNegativeBound } from "./query-schema.js";
import { err, ok, type Result } from "../result.js";

/** The relation links shared by OneRoster collection pages. */
export interface OneRosterRestPageLinks {
  readonly first?: string;
  readonly prev?: string;
  readonly next?: string;
  readonly last?: string;
}

/** The pagination metadata shared by versioned OneRoster REST bindings. */
export interface OneRosterRestPageMetadata {
  readonly limit: number;
  readonly offset: number;
  readonly totalCount?: number;
  readonly links: OneRosterRestPageLinks;
}

/** A validated collection page shared by the versioned REST clients. */
export interface OneRosterRestPage<TValue> extends OneRosterRestPageMetadata {
  readonly items: ReadonlyArray<TValue>;
}

/** Decode response headers using the request query and version-specific error type. */
export type OneRosterRestPageParser<TQuery, TError> = (
  headers: Headers,
  query: TQuery | undefined,
  operationId: string,
) => Result<OneRosterRestPageMetadata, TError>;

/** Determine whether a parsed page advertises or implies another page. */
export function hasMoreOneRosterRestPage(page: OneRosterRestPage<unknown>): boolean {
  if (page.links.next !== undefined) return true;
  if (page.totalCount !== undefined) {
    return page.offset + page.items.length < page.totalCount;
  }
  return page.items.length > 0;
}

/** Bind a version's malformed-header error once and share the OneRoster paging defaults. */
export function createOneRosterRestPageParser<
  TQuery extends { readonly limit?: number; readonly offset?: number },
  TError,
>(createError: (operationId: string) => TError): OneRosterRestPageParser<TQuery, TError> {
  return (headers, query, operationId) => {
    const totalHeader = headers.get("X-Total-Count");
    let totalCount: number | undefined;
    if (totalHeader !== null) {
      if (!/^\d+$/.test(totalHeader)) return err(createError(operationId));
      const parsed = Number(totalHeader);
      if (!isNonNegativeBound(parsed)) return err(createError(operationId));
      totalCount = parsed;
    }
    const links = parseOneRosterRestPageLinks(headers.get("Link"), createError, operationId);
    if (links._tag === "err") return links;
    return ok({
      limit: query?.limit ?? 100,
      offset: query?.offset ?? 0,
      links: links.value,
      ...(totalCount === undefined ? {} : { totalCount }),
    });
  };
}

function parseOneRosterRestPageLinks<TError>(
  header: string | null,
  createError: (operationId: string) => TError,
  operationId: string,
): Result<OneRosterRestPageLinks, TError> {
  if (header === null || header.trim() === "") return ok({});
  const links: Partial<Record<keyof OneRosterRestPageLinks, string>> = {};
  for (const part of header.split(",")) {
    const match = /^\s*<([^>]+)>\s*;\s*rel="([^"]+)"\s*$/.exec(part);
    if (match === null) return err(createError(operationId));
    const target = match[1];
    const relation = match[2];
    if (target === undefined || relation === undefined || target.length === 0) {
      return err(createError(operationId));
    }
    if (relation === "first" || relation === "prev" || relation === "next" || relation === "last") {
      if (links[relation] !== undefined) return err(createError(operationId));
      links[relation] = target;
    }
  }
  return ok(links);
}

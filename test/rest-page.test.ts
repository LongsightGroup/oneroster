import { describe, expect, expectTypeOf, it } from "vitest";

import {
  hasMoreOneRosterV1p1Page,
  type OneRosterV1p1Page,
  type OneRosterV1p1PageLinks,
} from "../src/v1p1/index.js";
import { parseOneRosterV1p1PageMetadata } from "../src/v1p1/rest/page.js";
import {
  hasMoreOneRosterV1p2Page,
  parseOneRosterV1p2PageMetadata,
  type OneRosterV1p2Page,
  type OneRosterV1p2PageLinks,
} from "../src/v1p2/index.js";

it("keeps both public page and link types compatible", () => {
  expectTypeOf<OneRosterV1p1Page<string>>().toEqualTypeOf<OneRosterV1p2Page<string>>();
  expectTypeOf<OneRosterV1p1PageLinks>().toEqualTypeOf<OneRosterV1p2PageLinks>();
});

describe.each([
  {
    version: "1.1",
    parse: parseOneRosterV1p1PageMetadata,
    tag: "OneRosterV1p1PaginationError",
    message: "OneRoster pagination metadata is malformed.",
  },
  {
    version: "1.2",
    parse: parseOneRosterV1p2PageMetadata,
    tag: "OneRosterV1p2PaginationError",
    message: "Pagination metadata is malformed.",
  },
])("OneRoster $version page metadata", ({ parse, tag, message }) => {
  it("uses the binding defaults and omits an unknown total", () => {
    expect(parse(new Headers(), undefined, "getAllUsers")).toStrictEqual({
      _tag: "ok",
      value: { limit: 100, offset: 0, links: {} },
    });
  });

  it("preserves explicit bounds, totals and relation links", () => {
    const headers = new Headers({
      "X-Total-Count": "42",
      Link: '</users?offset=0>; rel="prev", </users?offset=20>; rel="next"',
    });
    expect(parse(headers, { limit: 10, offset: 10 }, "getAllUsers")).toStrictEqual({
      _tag: "ok",
      value: {
        limit: 10,
        offset: 10,
        totalCount: 42,
        links: { prev: "/users?offset=0", next: "/users?offset=20" },
      },
    });
  });

  it.each([
    ["X-Total-Count", "-1"],
    ["Link", '</a>; rel="next", </b>; rel="next"'],
  ])("returns the version-specific error for malformed %s", (name, value) => {
    expect(parse(new Headers({ [name]: value }), undefined, "getAllUsers")).toStrictEqual({
      _tag: "err",
      error: { _tag: tag, code: "malformed_pagination", operationId: "getAllUsers", message },
    });
  });
});

describe("OneRoster REST page termination", () => {
  it("gives a validated next link precedence over conflicting totals", () => {
    const page = {
      items: [],
      limit: 100,
      offset: 10,
      totalCount: 10,
      links: { next: "https://sis.example/users?offset=10" },
    };
    expect(hasMoreOneRosterV1p2Page(page)).toBe(true);
    expect(hasMoreOneRosterV1p1Page(page)).toBe(true);
  });

  it("uses totalCount when no next link is present", () => {
    expect(
      hasMoreOneRosterV1p2Page({
        items: [{}],
        limit: 1,
        offset: 0,
        totalCount: 1,
        links: {},
      }),
    ).toBe(false);
    expect(
      hasMoreOneRosterV1p2Page({
        items: [{}],
        limit: 1,
        offset: 0,
        totalCount: 2,
        links: {},
      }),
    ).toBe(true);
  });

  it("terminates an empty page and allows offset fallback for a non-empty page without totals", () => {
    expect(hasMoreOneRosterV1p2Page({ items: [], limit: 100, offset: 0, links: {} })).toBe(false);
    expect(hasMoreOneRosterV1p2Page({ items: [{}], limit: 100, offset: 0, links: {} })).toBe(true);
  });
});

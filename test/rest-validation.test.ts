import { describe, expect, it } from "vitest";
import {
  parseOneRosterV1p1User,
  parseOneRosterV1p1Result,
  parseOneRosterV1p1Resource,
} from "../src/v1p1/index.js";
import { createOneRosterV1p1CollectionParser } from "../src/v1p1/rest/payload.js";
import { parseOneRosterV1p1QueryInput } from "../src/v1p1/rest/query.js";
import {
  parseOneRosterV1p2QueryInput,
  parseOneRosterV1p2QueryParameters,
} from "../src/v1p2/rest/query.js";
import {
  parseOneRosterV1p2CategoryCollection,
  parseOneRosterV1p2StatusInfo,
  createOneRosterV1p2ResultCollectionWritePayload,
  parseOneRosterV1p2DateTime,
} from "../src/v1p2/index.js";

const base = { sourcedId: "item", status: "active", dateLastModified: "2026-01-02T03:04:05+02:00" };
const org = { type: "org", sourcedId: "school", href: "/orgs/school" };
const user = {
  ...base,
  username: "student",
  enabledUser: "true",
  givenName: "A",
  familyName: "B",
  role: "student",
  orgs: [org],
};

describe("REST version compatibility", () => {
  it("normalizes 1.1 offsets and folds the wire role and orgs into a single assignment", () => {
    expect(
      parseOneRosterV1p1User({ ...user, extra: true, orgs: [{ ...org, extra: true }] }),
    ).toEqual({
      _tag: "ok",
      value: {
        sourcedId: "item",
        status: "active",
        dateLastModified: "2026-01-02T01:04:05.000Z",
        username: "student",
        enabledUser: "true",
        givenName: "A",
        familyName: "B",
        role: { role: "student", orgs: [org] },
      },
    });
    expect(parseOneRosterV1p2DateTime(base.dateLastModified)._tag).toBe("err");
  });

  it("reports nested 1.1 reference and optional property errors at the caller's path", () => {
    const parse = createOneRosterV1p1CollectionParser("users", parseOneRosterV1p1User);
    expect(
      parse({ users: [user, { ...user, orgs: [org, { ...org, type: "user" }] }] }, "$.body"),
    ).toMatchObject({
      _tag: "err",
      error: [{ path: "$.body.users[1].orgs[1]", code: "payload.invalid_value" }],
    });
    expect(
      parse(
        { users: [{ ...user, userIds: [{ type: "local", identifier: undefined }] }] },
        "$.body",
      ),
    ).toMatchObject({
      _tag: "err",
      error: [{ path: "$.body.users[0].userIds[0].identifier", code: "payload.invalid_type" }],
    });
    expect(parse({ users: null }, "$")).toMatchObject({
      error: [
        { path: "$.users", code: "payload.invalid_value", message: "Expected a collection array." },
      ],
    });
  });

  it("validates 1.1 gradebook scores, calendar dates and resource lists", () => {
    const result = {
      ...base,
      lineItem: { ...org, type: "lineItem" },
      student: { ...org, type: "user" },
      scoreStatus: "fully graded",
      score: 0,
      scoreDate: "2024-02-29",
    };
    expect(parseOneRosterV1p1Result(result)._tag).toBe("ok");
    expect(parseOneRosterV1p1Result({ ...result, score: Infinity })).toMatchObject({
      error: [{ path: "$.score" }],
    });
    expect(parseOneRosterV1p1Result({ ...result, scoreDate: "2025-02-29" })).toMatchObject({
      error: [{ path: "$.scoreDate" }],
    });
    const resource = { ...base, vendorResourceId: "r", roles: [] };
    expect(parseOneRosterV1p1Resource(resource)._tag).toBe("ok");
    expect(parseOneRosterV1p1Resource({ ...resource, roles: [""] })).toMatchObject({
      error: [{ path: "$.roles[0]" }],
    });
  });

  it("keeps strict 1.2 envelopes and distinguishes read and write cardinality", () => {
    expect(parseOneRosterV1p2CategoryCollection({ categories: [] })).toEqual({
      _tag: "ok",
      value: { categories: [] },
    });
    expect(
      parseOneRosterV1p2CategoryCollection({ categories: null, "a.b": true }, "$.body"),
    ).toMatchObject({ error: [{ code: "payload.unknown_property", path: '$.body["a.b"]' }] });
    expect(createOneRosterV1p2ResultCollectionWritePayload([])).toMatchObject({
      error: [
        {
          path: "$",
          code: "payload.invalid_value",
          message: "A Gradebook write collection cannot be empty.",
        },
      ],
    });
    expect(createOneRosterV1p2ResultCollectionWritePayload({})).toMatchObject({
      error: [
        {
          path: "$",
          code: "payload.invalid_type",
          message: "Expected a non-empty collection array.",
        },
      ],
    });
  });

  it("retains indexed 1.2 status paths without copying the rejected token", () => {
    const minor = { imsx_codeMinorFieldName: "field", imsx_codeMinorFieldValue: "invaliddata" };
    const status = { imsx_codeMajor: "failure", imsx_severity: "error" };
    const parse = (value: string) =>
      parseOneRosterV1p2StatusInfo({
        ...status,
        imsx_CodeMinor: {
          imsx_codeMinorField: [minor, { ...minor, imsx_codeMinorFieldValue: value }],
        },
      });
    expect(parse("unsupported")._tag).toBe("ok");
    const invalid = parse("unrecognized-token");
    expect(invalid).toMatchObject({
      error: [
        {
          path: "$.imsx_StatusInfo.imsx_CodeMinor.imsx_codeMinorField[1].imsx_codeMinorFieldValue",
        },
      ],
    });
    expect(JSON.stringify(invalid)).not.toContain("unrecognized-token");
  });

  it("keeps versioned sorting and integer rules", () => {
    expect(parseOneRosterV1p1QueryInput({ sort: "org.name" })._tag).toBe("ok");
    expect(parseOneRosterV1p2QueryInput({ sort: "org.name" })).toMatchObject({
      error: [{ code: "query.invalid_combination", path: "$.sort" }],
    });
    expect(parseOneRosterV1p1QueryInput({ offset: 2 ** 53 })._tag).toBe("err");
    expect(parseOneRosterV1p2QueryInput({ offset: 2 ** 53 })._tag).toBe("ok");
  });

  it("checks query shape before filters and preserves URL lexical rules", () => {
    for (const { parse, prefix } of [
      { parse: parseOneRosterV1p1QueryInput, prefix: "" },
      { parse: parseOneRosterV1p2QueryInput, prefix: "query." },
    ]) {
      expect(parse({ limit: 0, fields: [false], filter: null })).toMatchObject({
        error: [{ code: prefix + "invalid_value", path: "$.fields" }],
      });
      expect(parse({ limit: undefined, fields: ["org.name"] })).toEqual({
        _tag: "ok",
        value: { fields: ["org.name"] },
      });
      expect(parse({ fields: ["org..name"] })).toMatchObject({
        error: [{ code: prefix + "invalid_field", path: "$.fields" }],
      });
    }
    for (const query of ["limit=01", "limit=1&limit=2", "limit=1.0"])
      expect(parseOneRosterV1p2QueryParameters(new URLSearchParams(query))).toMatchObject({
        error: [{ path: "$.limit" }],
      });
  });
});

import { describe, expect, it } from "vitest";

import {
  findOneRosterV1p2Operation,
  oneRosterV1p2Operations,
  parseOneRosterV1p2AcademicSession,
  parseOneRosterV1p2AcademicSessionCollection,
  parseOneRosterV1p2Category,
  parseOneRosterV1p2Class,
  parseOneRosterV1p2Course,
  parseOneRosterV1p2Date,
  parseOneRosterV1p2DateTime,
  parseOneRosterV1p2Demographics,
  parseOneRosterV1p2Enrollment,
  parseOneRosterV1p2LineItem,
  parseOneRosterV1p2Metadata,
  parseOneRosterV1p2Org,
  parseOneRosterV1p2Reference,
  parseOneRosterV1p2Resource,
  parseOneRosterV1p2Result,
  parseOneRosterV1p2ScoreScale,
  parseOneRosterV1p2StatusInfo,
  parseOneRosterV1p2User,
  parseOneRosterV1p2UserSingleton,
} from "../src/v1p2/index.js";

const href = (kind: string, id: string) => `https://sis.example/ims/oneroster/${kind}/${id}`;

const orgReference = { href: href("orgs", "org-1"), sourcedId: "org-1", type: "org" } as const;
const classReference = {
  href: href("classes", "class-1"),
  sourcedId: "class-1",
  type: "class",
} as const;
const courseReference = {
  href: href("courses", "course-1"),
  sourcedId: "course-1",
  type: "course",
} as const;
const sessionReference = {
  href: href("academicSessions", "term-1"),
  sourcedId: "term-1",
  type: "academicSession",
} as const;
const userReference = { href: href("users", "user-1"), sourcedId: "user-1", type: "user" } as const;

const academicSession = {
  sourcedId: "term-1",
  status: "active",
  dateLastModified: "2025-01-01T00:00:00Z",
  title: "Term One",
  startDate: "2025-01-01",
  endDate: "2025-06-01",
  type: "term",
  schoolYear: "2025",
};

const org = {
  sourcedId: "org-1",
  status: "active",
  dateLastModified: "2025-01-01T00:00:00Z",
  name: "Example School",
  type: "school",
  identifier: "school-1",
};

const course = {
  sourcedId: "course-1",
  status: "active",
  dateLastModified: "2025-01-01T00:00:00Z",
  title: "Algebra",
  courseCode: "ALG-1",
  schoolYear: sessionReference,
  org: orgReference,
};

const rosterClass = {
  sourcedId: "class-1",
  status: "active",
  dateLastModified: "2025-01-01T00:00:00Z",
  title: "Algebra A",
  course: courseReference,
  school: orgReference,
  terms: [sessionReference],
};

const user = {
  sourcedId: "user-1",
  status: "active",
  dateLastModified: "2025-01-01T00:00:00Z",
  enabledUser: "true",
  givenName: "Example",
  familyName: "Learner",
  roles: [{ roleType: "primary", role: "student", org: orgReference }],
};

const enrollment = {
  sourcedId: "enrollment-1",
  status: "active",
  dateLastModified: "2025-01-01T00:00:00Z",
  user: userReference,
  class: classReference,
  school: orgReference,
  role: "student",
  primary: "true",
};

const demographics = {
  sourcedId: "demographics-1",
  status: "active",
  dateLastModified: "2025-01-01T00:00:00Z",
  sex: "unspecified",
};

const category = {
  sourcedId: "category-1",
  status: "active",
  dateLastModified: "2025-01-01T00:00:00Z",
  title: "Assessments",
};

const scoreScale = {
  sourcedId: "scale-1",
  status: "active",
  dateLastModified: "2025-01-01T00:00:00Z",
  title: "Percent",
  type: "numeric",
  class: classReference,
  scoreScaleValue: [{ itemValueLHS: "0", itemValueRHS: "0" }],
};

const lineItem = {
  sourcedId: "line-item-1",
  status: "active",
  dateLastModified: "2025-01-01T00:00:00Z",
  title: "Unit One",
  assignDate: "2025-01-01T00:00:00Z",
  dueDate: "2025-02-01T00:00:00Z",
  class: classReference,
  school: orgReference,
  category: { href: href("categories", "category-1"), sourcedId: "category-1", type: "category" },
};

const result = {
  sourcedId: "result-1",
  status: "active",
  dateLastModified: "2025-01-01T00:00:00Z",
  lineItem: { href: href("lineItems", "line-item-1"), sourcedId: "line-item-1", type: "lineItem" },
  student: userReference,
  scoreStatus: "fully graded",
  scoreDate: "2025-02-02",
  score: 95,
};

const resource = {
  sourcedId: "resource-1",
  status: "active",
  dateLastModified: "2025-01-01T00:00:00Z",
  title: "Example Resource",
  vendorResourceId: "vendor-resource-1",
  roles: ["student"],
  importance: "primary",
};

describe("OneRoster 1.2 REST contracts", () => {
  it("parses the three service model families and common payloads", () => {
    expect(parseOneRosterV1p2AcademicSession(academicSession)._tag).toBe("ok");
    expect(parseOneRosterV1p2Org(org)._tag).toBe("ok");
    expect(parseOneRosterV1p2Course(course)._tag).toBe("ok");
    expect(parseOneRosterV1p2Class(rosterClass)._tag).toBe("ok");
    expect(parseOneRosterV1p2User(user)._tag).toBe("ok");
    expect(parseOneRosterV1p2Enrollment(enrollment)._tag).toBe("ok");
    expect(parseOneRosterV1p2Demographics(demographics)._tag).toBe("ok");
    expect(parseOneRosterV1p2Category(category)._tag).toBe("ok");
    expect(parseOneRosterV1p2ScoreScale(scoreScale)._tag).toBe("ok");
    expect(parseOneRosterV1p2LineItem(lineItem)._tag).toBe("ok");
    expect(parseOneRosterV1p2Result(result)._tag).toBe("ok");
    expect(parseOneRosterV1p2Resource(resource)._tag).toBe("ok");
    expect(
      parseOneRosterV1p2AcademicSessionCollection({ academicSessions: [academicSession] })._tag,
    ).toBe("ok");
    expect(parseOneRosterV1p2UserSingleton({ user })._tag).toBe("ok");
  });

  it("parses canonical primitives, metadata, references, and status payloads", () => {
    expect(parseOneRosterV1p2Date("2025-02-02")).toMatchObject({ _tag: "ok", value: "2025-02-02" });
    expect(parseOneRosterV1p2DateTime("2025-02-02T01:02:03+00:00")).toMatchObject({
      _tag: "ok",
      value: "2025-02-02T01:02:03.000Z",
    });
    expect(parseOneRosterV1p2Metadata({ "x-example": [true, 1, null] })._tag).toBe("ok");
    expect(parseOneRosterV1p2Reference(orgReference, "org")._tag).toBe("ok");
    expect(
      parseOneRosterV1p2StatusInfo({ imsx_codeMajor: "failure", imsx_severity: "error" })._tag,
    ).toBe("ok");
  });

  it("rejects malformed required, nested, vocabulary, and extension values safely", () => {
    const missing = parseOneRosterV1p2User({ ...user, roles: [] });
    expect(missing._tag).toBe("err");
    expect(JSON.stringify(missing)).not.toContain("Learner");

    const nested = parseOneRosterV1p2Class({
      ...rosterClass,
      terms: [{ ...sessionReference, type: "course" }],
    });
    expect(nested._tag).toBe("err");
    expect(nested._tag === "err" ? nested.error[0]?.path : "").toContain("terms");

    expect(parseOneRosterV1p2DateTime("2025-02-02T01:02:03-05:00")._tag).toBe("err");
    expect(parseOneRosterV1p2Resource({ ...resource, importance: "critical" })._tag).toBe("err");
    expect(parseOneRosterV1p2Metadata({ password: undefined })._tag).toBe("err");
    expect(parseOneRosterV1p2User({ ...user, unexpected: "value" })._tag).toBe("err");
  });

  it.each([
    { fields: { roles: [] }, code: "payload.invalid_value", path: "$.roles" },
    { fields: { roles: [{}] }, code: "payload.missing_property", path: "$.roles[0].roleType" },
    {
      fields: { roles: [{ ...user.roles[0], org: { ...orgReference, href: "relative" } }] },
      code: "payload.invalid_format",
      path: "$.roles[0].org.href",
    },
    { fields: { email: undefined }, code: "payload.invalid_type", path: "$.email" },
    {
      fields: { givenName: "", "vendor.field": 1 },
      code: "payload.unknown_property",
      path: '$["vendor.field"]',
    },
    {
      fields: { metadata: { list: [Infinity] } },
      code: "payload.invalid_value",
      path: "$.metadata.list[0]",
    },
  ])("returns the first safe diagnostic at $path", ({ fields, code, path }) => {
    const parsed = parseOneRosterV1p2User({ ...user, ...fields });
    expect(parsed).toMatchObject({ _tag: "err", error: [{ code, path }] });
    expect(JSON.stringify(parsed)).not.toContain("Learner");
  });

  it("validates credentials inside profiles without echoing rejected data", () => {
    const parsed = parseOneRosterV1p2User({
      ...user,
      userProfiles: [
        {
          profileId: "urn:example:profile",
          profileType: "example",
          vendorId: "vendor",
          credentials: [
            { type: "example", username: "example", password: { detail: "private value" } },
          ],
        },
      ],
    });
    expect(parsed).toMatchObject({
      _tag: "err",
      error: [
        {
          code: "payload.invalid_type",
          path: "$.userProfiles[0].credentials[0].password",
        },
      ],
    });
    expect(JSON.stringify(parsed)).not.toContain("private value");
  });

  it("normalizes timestamps and preserves valid extension values on a rostering entity", () => {
    const parsed = parseOneRosterV1p2Org({
      ...org,
      type: "ext:campus",
      dateLastModified: "2025-01-01T00:00:00+00:00",
      children: [orgReference],
    });
    expect(parsed).toEqual({
      _tag: "ok",
      value: {
        ...org,
        type: "ext:campus",
        dateLastModified: "2025-01-01T00:00:00.000Z",
        children: [orgReference],
      },
    });
  });

  it("keeps zero weights, score bounds and nested scores distinct from absent values", () => {
    expect(parseOneRosterV1p2Category({ ...category, weight: 0 })).toMatchObject({
      _tag: "ok",
      value: { weight: 0 },
    });
    expect(
      parseOneRosterV1p2LineItem({ ...lineItem, resultValueMin: 0, resultValueMax: 100 }),
    ).toMatchObject({
      _tag: "ok",
      value: { resultValueMin: 0, resultValueMax: 100 },
    });
    const learningObjectiveSet = [
      {
        source: "/vendor1",
        learningObjectiveResults: [
          { learningObjectiveId: "objective-A", score: 0 },
          { learningObjectiveId: "objective-B", textScore: "pending" },
        ],
      },
    ];
    const parsed = parseOneRosterV1p2Result({ ...result, score: 0, learningObjectiveSet });
    if (parsed._tag === "err") throw new Error("Expected a valid result.");
    expect(parsed.value.score).toBe(0);
    expect(parsed.value.learningObjectiveSet).toEqual(learningObjectiveSet);
  });

  it("reports the exact field for malformed mappings and non-finite scores", () => {
    expect(parseOneRosterV1p2ScoreScale({ ...scoreScale, scoreScaleValue: [] })).toMatchObject({
      _tag: "err",
      error: [{ code: "payload.invalid_value", path: "$.scoreScaleValue" }],
    });
    expect(
      parseOneRosterV1p2ScoreScale({
        ...scoreScale,
        scoreScaleValue: [...scoreScale.scoreScaleValue, { itemValueLHS: "1" }],
      }),
    ).toMatchObject({
      _tag: "err",
      error: [{ code: "payload.missing_property", path: "$.scoreScaleValue[1].itemValueRHS" }],
    });
    expect(
      parseOneRosterV1p2Result({
        ...result,
        learningObjectiveSet: [
          {
            source: "case",
            learningObjectiveResults: [{ learningObjectiveId: "obj", score: Infinity }],
          },
        ],
      }),
    ).toMatchObject({
      _tag: "err",
      error: [
        {
          code: "payload.invalid_type",
          path: "$.learningObjectiveSet[0].learningObjectiveResults[0].score",
        },
      ],
    });
  });

  it("distinguishes gradebook objective sources from role extension tokens", () => {
    expect(
      parseOneRosterV1p2LineItem({
        ...lineItem,
        learningObjectiveSet: [{ source: "ext:vendor", learningObjectiveIds: ["id"] }],
      }),
    ).toMatchObject({
      _tag: "err",
      error: [
        {
          code: "payload.invalid_value",
          path: "$.learningObjectiveSet[0].source",
          message: "The learning-objective source is not valid.",
        },
      ],
    });
    expect(
      parseOneRosterV1p2Resource({ ...resource, roles: ["student", "ext:vendor"] }),
    ).toMatchObject({ _tag: "ok", value: { roles: ["student", "ext:vendor"] } });
    expect(parseOneRosterV1p2Resource({ ...resource, roles: ["student", "vendor"] })).toMatchObject(
      { _tag: "err", error: [{ code: "payload.invalid_value", path: "$.roles[1]" }] },
    );
    expect(parseOneRosterV1p2Resource({ ...resource, importance: "ext:vendor" })).toMatchObject({
      _tag: "err",
      error: [{ code: "payload.invalid_value", path: "$.importance" }],
    });
  });

  it("contains unique official operation IDs and method/path pairs", () => {
    expect(oneRosterV1p2Operations.length).toBe(81);
    expect(new Set(oneRosterV1p2Operations.map((operation) => operation.operationId)).size).toBe(
      oneRosterV1p2Operations.length,
    );
    expect(
      new Set(
        oneRosterV1p2Operations.map(
          (operation) => `${operation.method} ${operation.service} ${operation.path}`,
        ),
      ).size,
    ).toBe(oneRosterV1p2Operations.length);
    expect(findOneRosterV1p2Operation("getAllUsers")).toMatchObject({
      method: "GET",
      path: "/users",
      responseKind: "collection",
    });
    expect(findOneRosterV1p2Operation("putResult")).toMatchObject({
      method: "PUT",
      path: "/results/{sourcedId}",
      responseKind: "noContent",
    });
  });
});

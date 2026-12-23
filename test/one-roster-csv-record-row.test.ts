import { describe, expect, it } from "vitest";

import { parseOneRosterCsvRosteringZip } from "../src/index.js";
import { manifestCsv, zipPackage } from "./fixtures/one-roster-csv-package-fixtures.js";
import {
  expectRosteringOk,
  expectRosteringErr,
} from "./fixtures/one-roster-csv-rostering-assertions.js";
import {
  classesCsv,
  classRow,
  coursesCsv,
  orgRow,
  orgsCsv,
  userRow,
  usersCsv,
} from "./fixtures/one-roster-csv-rostering-rows.js";

describe("OneRoster CSV record decoding", () => {
  it("keeps independent delta records when adjacent users have different blank cells", () => {
    const dateLastModified = "2026-01-01T00:00:00.000Z";
    const { users } = expectRosteringOk(
      parseOneRosterCsvRosteringZip(
        zipPackage({
          "manifest.csv": manifestCsv({ modes: new Map([["users.csv", "delta"]]) }),
          "users.csv": usersCsv([
            userRow({
              status: "active",
              dateLastModified,
              enabledUser: "false",
              agentSourcedIds: "a,b",
              primaryOrgSourcedId: "org",
            }),
            userRow({ sourcedId: "user-2", status: "tobedeleted", dateLastModified }),
          ]),
        }),
      ),
    );
    expect(users[0]).toMatchObject({
      rowNumber: 2,
      enabledUser: false,
      agentSourcedIds: ["a", "b"],
      primaryOrgSourcedId: "org",
      lifecycle: { mode: "delta", status: "active", dateLastModified },
    });
    expect(users[1]).toMatchObject({
      rowNumber: 3,
      enabledUser: true,
      agentSourcedIds: [],
      primaryOrgSourcedId: undefined,
      lifecycle: { mode: "delta", status: "tobedeleted", dateLastModified },
    });
  });

  it("reports all flat column failures even when lifecycle decoding also fails", () => {
    const errors = expectRosteringErr(
      parseOneRosterCsvRosteringZip(
        zipPackage({
          "manifest.csv": manifestCsv({ modes: new Map([["users.csv", "bulk"]]) }),
          "users.csv": usersCsv([
            userRow({
              status: "active",
              enabledUser: "no",
              username: "",
              agentSourcedIds: "bad id,also bad",
            }),
          ]),
        }),
      ),
    );
    expect(errors.map(({ field, code }) => [field, code])).toEqual([
      ["status", "row.field_forbidden_in_bulk"],
      ["enabledUser", "row.invalid_boolean"],
      ["username", "row.missing_required_value"],
      ["agentSourcedIds", "row.invalid_guid"],
      ["agentSourcedIds", "row.invalid_guid"],
    ]);
  });

  it("reports common, scalar, list and paired-column failures together in source order", () => {
    const diagnostics = expectRosteringErr(
      parseOneRosterCsvRosteringZip(
        zipPackage({
          "manifest.csv": manifestCsv({ modes: new Map([["classes.csv", "bulk"]]) }),
          "classes.csv": classesCsv([
            classRow({
              sourcedId: "private id",
              status: "active",
              courseSourcedId: "",
              termSourcedIds: "private term,valid,another invalid",
              subjects: "Math,Science",
              subjectCodes: "MATH",
            }),
            classRow({ schoolSourcedId: "private school", subjects: "Math,,Science" }),
          ]),
        }),
      ),
    );
    expect(
      diagnostics.map(({ fileName, rowNumber, field, code }) => [fileName, rowNumber, field, code]),
    ).toEqual([
      ["classes.csv", 2, "sourcedId", "row.invalid_guid"],
      ["classes.csv", 2, "status", "row.field_forbidden_in_bulk"],
      ["classes.csv", 2, "courseSourcedId", "row.missing_required_value"],
      ["classes.csv", 2, "termSourcedIds", "row.invalid_guid"],
      ["classes.csv", 2, "termSourcedIds", "row.invalid_guid"],
      ["classes.csv", 2, "subjectCodes", "row.invalid_list"],
      ["classes.csv", 3, "schoolSourcedId", "row.invalid_guid"],
      ["classes.csv", 3, "subjects", "row.invalid_list"],
    ]);
    expect(JSON.stringify(diagnostics)).not.toContain("private");
  });

  it("keeps rows when optional scalar fields are absent", () => {
    const result = parseOneRosterCsvRosteringZip(
      zipPackage({
        "manifest.csv": manifestCsv({
          modes: new Map([
            ["orgs.csv", "bulk"],
            ["courses.csv", "bulk"],
          ]),
        }),
        "orgs.csv": orgsCsv([orgRow({ sourcedId: "org-1" })]),
        "courses.csv": coursesCsv([
          ["course-1", "", "", "", "Algebra One", "", "9", "org-1", "Math", "MATH"],
        ]),
      }),
    );

    const packageValue = expectRosteringOk(result);

    expect(packageValue.courses).toHaveLength(1);
    expect(packageValue.courses[0]?.courseCode).toBeUndefined();
  });

  it("keeps rows when optional list fields are absent", () => {
    const result = parseOneRosterCsvRosteringZip(
      zipPackage({
        "manifest.csv": manifestCsv({
          modes: new Map([
            ["orgs.csv", "bulk"],
            ["courses.csv", "bulk"],
          ]),
        }),
        "orgs.csv": orgsCsv([orgRow({ sourcedId: "org-1" })]),
        "courses.csv": coursesCsv([
          ["course-1", "", "", "", "Algebra One", "ALG1", "", "org-1", "", ""],
        ]),
      }),
    );

    const packageValue = expectRosteringOk(result);

    expect(packageValue.courses).toHaveLength(1);
    expect(packageValue.courses[0]?.grades).toEqual([]);
    expect(packageValue.courses[0]?.subjects).toEqual([]);
    expect(packageValue.courses[0]?.subjectCodes).toEqual([]);
  });
});

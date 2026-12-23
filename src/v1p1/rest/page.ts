import { createOneRosterRestPageParser } from "../../rest/page.js";
import type { OneRosterV1p1PaginationError } from "./error.js";
import type { OneRosterV1p1Query } from "./query.js";

export type {
  OneRosterRestPage as OneRosterV1p1Page,
  OneRosterRestPageLinks as OneRosterV1p1PageLinks,
} from "../../rest/page.js";

/** Parse v1.1 pagination headers without retaining response bodies. */
export const parseOneRosterV1p1PageMetadata = createOneRosterRestPageParser<
  OneRosterV1p1Query,
  OneRosterV1p1PaginationError
>((operationId) => ({
  _tag: "OneRosterV1p1PaginationError",
  code: "malformed_pagination",
  operationId,
  message: "OneRoster pagination metadata is malformed.",
}));

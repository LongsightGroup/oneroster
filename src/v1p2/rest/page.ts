import { createOneRosterRestPageParser } from "../../rest/page.js";
import type { OneRosterV1p2PaginationError } from "./error.js";
import type { OneRosterV1p2Query } from "./query.js";

export type {
  OneRosterRestPage as OneRosterV1p2Page,
  OneRosterRestPageLinks as OneRosterV1p2PageLinks,
} from "../../rest/page.js";

/** Parse v1.2 pagination headers without retaining response bodies. */
export const parseOneRosterV1p2PageMetadata = createOneRosterRestPageParser<
  OneRosterV1p2Query,
  OneRosterV1p2PaginationError
>((operationId) => ({
  _tag: "OneRosterV1p2PaginationError",
  code: "malformed_pagination",
  operationId,
  message: "Pagination metadata is malformed.",
}));

import * as Schema from "effect/Schema";
import type { Result } from "../../result.js";
import type { OneRosterV1p1EntityBase } from "./entity.js";
import type { OneRosterV1p1Date, Diagnostics } from "./primitive.js";
import { parser, entityFields, date, booleanToken } from "./entity-schema.js";

/** Demographic data. */
export interface OneRosterV1p1Demographics extends OneRosterV1p1EntityBase {
  readonly birthDate?: OneRosterV1p1Date;
  readonly sex?: string;
  readonly americanIndianOrAlaskaNative?: "true" | "false";
  readonly asian?: "true" | "false";
  readonly blackOrAfricanAmerican?: "true" | "false";
  readonly nativeHawaiianOrOtherPacificIslander?: "true" | "false";
  readonly white?: "true" | "false";
  readonly demographicRaceTwoOrMoreRaces?: "true" | "false";
  readonly hispanicOrLatinoEthnicity?: "true" | "false";
  readonly countryOfBirthCode?: string;
  readonly stateOfBirthAbbreviation?: string;
  readonly cityOfBirth?: string;
  readonly publicSchoolResidenceStatus?: string;
}

const decodeDemographics = parser(
  Schema.Struct({
    ...entityFields,
    birthDate: Schema.optionalKey(date),
    sex: Schema.optionalKey(Schema.NonEmptyString),
    americanIndianOrAlaskaNative: Schema.optionalKey(booleanToken),
    asian: Schema.optionalKey(booleanToken),
    blackOrAfricanAmerican: Schema.optionalKey(booleanToken),
    nativeHawaiianOrOtherPacificIslander: Schema.optionalKey(booleanToken),
    white: Schema.optionalKey(booleanToken),
    demographicRaceTwoOrMoreRaces: Schema.optionalKey(booleanToken),
    hispanicOrLatinoEthnicity: Schema.optionalKey(booleanToken),
    countryOfBirthCode: Schema.optionalKey(Schema.NonEmptyString),
    stateOfBirthAbbreviation: Schema.optionalKey(Schema.NonEmptyString),
    cityOfBirth: Schema.optionalKey(Schema.NonEmptyString),
    publicSchoolResidenceStatus: Schema.optionalKey(Schema.NonEmptyString),
  }),
);

/** Parse demographics. */
export function parseOneRosterV1p1Demographics(
  input: unknown,
  path = "$",
): Result<OneRosterV1p1Demographics, Diagnostics> {
  return decodeDemographics(input, path);
}

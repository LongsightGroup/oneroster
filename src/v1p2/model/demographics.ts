import * as Schema from "effect/Schema";
import type { OneRosterV1p2EntityBase, RootParser } from "./entity.js";
import type { OneRosterV1p2Date, OneRosterV1p2ExtensionToken } from "./primitive.js";
import {
  entityFields,
  entityParser,
  booleanToken,
  calendarDate,
  extensibleToken,
} from "./entity-schema.js";

/** The demographics sex vocabulary. */
export type OneRosterV1p2DemographicsSex =
  | "male"
  | "female"
  | "unspecified"
  | "other"
  | OneRosterV1p2ExtensionToken;
/** A demographics entity. */
export interface OneRosterV1p2Demographics extends OneRosterV1p2EntityBase {
  readonly birthDate?: OneRosterV1p2Date;
  readonly sex?: OneRosterV1p2DemographicsSex;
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

/** Parse a demographics entity. */
export const parseOneRosterV1p2Demographics: RootParser<OneRosterV1p2Demographics> = entityParser(
  Schema.Struct({
    ...entityFields,
    birthDate: Schema.optionalKey(calendarDate),
    sex: Schema.optionalKey(extensibleToken("male", "female", "unspecified", "other")),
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

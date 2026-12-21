import { describe, expect, expectTypeOf, it } from "vitest";

import { ASSIGNMENT_RELATIONS, type AssignmentRelation } from "@/features/period/assignments";

import { Constants } from "@/types/database";

import {
  ALL_RATER_TYPE_LABELS,
  ALL_RATER_TYPES,
  ASSIGNMENT_RELATION_TO_RATER_TYPE,
  isAnyRaterType,
  isParticipantRaterType,
  isPrototypeRaterType,
  isRaterType,
  PARTICIPANT_RATER_TYPES,
  PROTOTYPE_RATER_TYPES,
  RATER_TYPE_LABELS,
  RATER_TYPES,
} from "./rater-types";

describe("rater types", () => {
  it("has the six AC2 relations with a label each", () => {
    expect(RATER_TYPES).toHaveLength(6);
    expect(Object.keys(RATER_TYPE_LABELS).sort()).toEqual([...RATER_TYPES].sort());
  });

  it("recognises database values only", () => {
    expect(isRaterType("teammate")).toBe(true);
    expect(isRaterType("peer")).toBe(false);
  });

  it("defines participant-only rater types excluding mentor and program_team", () => {
    expect(PARTICIPANT_RATER_TYPES).toEqual([
      "self",
      "teammate",
      "member_to_mentor",
      "member_to_program_team",
    ]);
    expect(PARTICIPANT_RATER_TYPES.every(isRaterType)).toBe(true);
    expect(PARTICIPANT_RATER_TYPES.every(isParticipantRaterType)).toBe(true);
    expect(isParticipantRaterType("mentor")).toBe(false);
    expect(isParticipantRaterType("program_team")).toBe(false);
    expect(isParticipantRaterType("unknown")).toBe(false);
  });

  it("keeps the six relations apart from the prototype ones", () => {
    expect(PROTOTYPE_RATER_TYPES).toEqual([
      "progress_survey",
      "lead",
      "member_to_lead",
      "technical_lead",
      "member_to_technical_lead",
    ]);
    expect(ALL_RATER_TYPES).toEqual([...RATER_TYPES, ...PROTOTYPE_RATER_TYPES]);
    expect(PROTOTYPE_RATER_TYPES.some(isRaterType)).toBe(false);
    expect(PROTOTYPE_RATER_TYPES.every(isPrototypeRaterType)).toBe(true);
    expect(isPrototypeRaterType("teammate")).toBe(false);
  });

  it("covers every database rater_type value", () => {
    expect([...ALL_RATER_TYPES].sort()).toEqual([...Constants.deg360.Enums.rater_type].sort());
    expect(ALL_RATER_TYPES.every(isAnyRaterType)).toBe(true);
    expect(isAnyRaterType("peer")).toBe(false);
  });

  it("labels every value in Turkish", () => {
    expect(Object.keys(ALL_RATER_TYPE_LABELS).sort()).toEqual([...ALL_RATER_TYPES].sort());
    expect(ALL_RATER_TYPE_LABELS).toMatchObject({
      teammate: "Akran",
      progress_survey: "İlerleme anketi",
      lead: "Lead → Üye",
      member_to_lead: "Üye → Lead",
      technical_lead: "Teknik liderlik → Üye",
      member_to_technical_lead: "Üye → Teknik liderlik",
    });
  });

  it("maps every assignment relation name to a different database value", () => {
    expectTypeOf<keyof typeof ASSIGNMENT_RELATION_TO_RATER_TYPE>().toEqualTypeOf<AssignmentRelation>();
    expect(Object.keys(ASSIGNMENT_RELATION_TO_RATER_TYPE).sort()).toEqual(
      [...ASSIGNMENT_RELATIONS].sort(),
    );
    const values = Object.values(ASSIGNMENT_RELATION_TO_RATER_TYPE);
    expect(new Set(values).size).toBe(values.length);
    expect(values.every(isRaterType)).toBe(true);
  });
});

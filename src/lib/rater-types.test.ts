import { describe, expect, expectTypeOf, it } from "vitest";

import { ASSIGNMENT_RELATIONS, type AssignmentRelation } from "@/features/period/assignments";

import {
  ASSIGNMENT_RELATION_TO_RATER_TYPE,
  isParticipantRaterType,
  isRaterType,
  PARTICIPANT_RATER_TYPES,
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

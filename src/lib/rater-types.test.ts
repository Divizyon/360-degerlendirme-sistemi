import { describe, expect, expectTypeOf, it } from "vitest";

import { ASSIGNMENT_RELATIONS, type AssignmentRelation } from "@/features/period/assignments";

import {
  ASSIGNMENT_RELATION_TO_RATER_TYPE,
  isRaterType,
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

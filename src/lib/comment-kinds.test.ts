import { describe, expect, it } from "vitest";

import { commentKindSchema, countCommentKinds, filterByCommentKind } from "./comment-kinds";

const items = [
  { kind: "strength" as const, id: 1 },
  { kind: "improvement" as const, id: 2 },
  { kind: "unspecified" as const, id: 3 },
  { kind: "strength" as const, id: 4 },
];

describe("comment kinds", () => {
  it("reads unknown or empty kinds as unspecified", () => {
    expect(commentKindSchema.parse("strength")).toBe("strength");
    expect(commentKindSchema.parse("improvement")).toBe("improvement");
    expect(commentKindSchema.parse("unspecified")).toBe("unspecified");
    expect(commentKindSchema.parse(null)).toBe("unspecified");
    expect(commentKindSchema.parse("other")).toBe("unspecified");
  });

  it("shows every comment under Tümü, including unspecified", () => {
    expect(filterByCommentKind(items, "all").map((i) => i.id)).toEqual([1, 2, 3, 4]);
    expect(filterByCommentKind(items, "strength").map((i) => i.id)).toEqual([1, 4]);
    expect(filterByCommentKind(items, "improvement").map((i) => i.id)).toEqual([2]);
  });

  it("counts the tabs", () => {
    expect(countCommentKinds(items)).toEqual({ all: 4, strength: 2, improvement: 1 });
  });
});

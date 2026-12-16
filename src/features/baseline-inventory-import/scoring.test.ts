import { describe, expect, it } from "vitest";

import type { InventoryItem } from "./schemas";
import { scoreInventory } from "./scoring";

const items: InventoryItem[] = [
  { code: "M1", competencyId: "c-a", scored: true },
  { code: "M2", competencyId: "c-a", scored: true },
  { code: "M3", competencyId: "c-b", scored: true },
  { code: "M4", competencyId: "c-b", scored: false },
];

describe("scoreInventory", () => {
  it("averages the scored items of each competency", () => {
    const scores = scoreInventory({ participantId: "p", scores: { M1: 3, M2: 4, M3: 5 }, choices: {}, texts: {} }, items);

    expect(scores).toEqual([
      { competencyId: "c-a", score: 3.5, answerCount: 2 },
      { competencyId: "c-b", score: 5, answerCount: 1 },
    ]);
  });

  it("skips items without a competency (inventory set)", () => {
    const row = { participantId: "p", scores: { M1: 3, M9: 5 }, choices: {}, texts: {} };

    expect(scoreInventory(row, [...items, { code: "M9", competencyId: null, scored: true }])).toEqual([
      { competencyId: "c-a", score: 3, answerCount: 1 },
    ]);
  });

  it("does not count 'cannot evaluate' as zero", () => {
    const scores = scoreInventory(
      { participantId: "p", scores: { M1: 4, M2: "cannotEvaluate", M3: "cannotEvaluate" }, choices: {}, texts: {} },
      items,
    );

    expect(scores).toEqual([{ competencyId: "c-a", score: 4, answerCount: 1 }]);
  });
});

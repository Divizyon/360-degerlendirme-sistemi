import { describe, expect, it } from "vitest";

import { activeParticipantIds, toInventoryItems, toParticipants, toQuestionRefs } from "./context";

describe("toInventoryItems", () => {
  it("orders by position and scores only scale questions", () => {
    expect(
      toInventoryItems([
        { position: 2, competency_id: "c-b", question_type: "open_ended" },
        { position: 1, competency_id: "c-a", question_type: "scale" },
      ]),
    ).toEqual([
      { code: "M1", competencyId: "c-a", scored: true },
      { code: "M2", competencyId: "c-b", scored: false },
    ]);
  });
});

describe("activeParticipantIds", () => {
  const now = new Date("2026-12-05T12:00:00Z");

  it("drops expired roles and repeated people", () => {
    expect(
      activeParticipantIds(
        [
          { user_id: "a", expires_at: null },
          { user_id: "b", expires_at: "2026-12-01T00:00:00Z" },
          { user_id: "c", expires_at: "2027-01-01T00:00:00Z" },
          { user_id: "a", expires_at: null },
        ],
        now,
      ),
    ).toEqual(["a", "c"]);
  });
});

describe("toParticipants", () => {
  it("keeps only active people", () => {
    expect(
      toParticipants([
        { id: "a", email: "a@example.com", is_active: true },
        { id: "b", email: "b@example.com", is_active: false },
      ]),
    ).toEqual([{ id: "a", email: "a@example.com" }]);
  });
});

describe("toQuestionRefs", () => {
  it("maps each item code to its question and scored options", () => {
    expect(
      toQuestionRefs([
        {
          id: "q1",
          position: 1,
          competency_id: "c-a",
          question_type: "scale",
          question_options: [
            { id: "o1", score: 1 },
            { id: "o2", score: 2 },
            { id: "o-na", score: null },
          ],
        },
      ]),
    ).toEqual({ M1: { periodQuestionId: "q1", optionIdByScore: { 1: "o1", 2: "o2" } } });
  });
});

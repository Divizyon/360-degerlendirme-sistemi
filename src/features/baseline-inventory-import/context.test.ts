import { describe, expect, it } from "vitest";

import { toInventoryItems, toParticipants, toQuestionRefs } from "./context";

describe("toInventoryItems", () => {
  it("orders by position, uses the trimmed question text as column and scores only scale questions", () => {
    expect(
      toInventoryItems([
        { position: 2, body: "Yorum ", competency_id: "c-b", question_type: "open_ended", question_options: [] },
        { position: 1, body: " Kendi işin [Görevi teslim etmek]", competency_id: "c-a", question_type: "scale", question_options: [] },
      ]),
    ).toEqual([
      { code: "Kendi işin [Görevi teslim etmek]", competencyId: "c-a", scored: true },
      { code: "Yorum", competencyId: "c-b", scored: false },
    ]);
  });

  it("gives multiple choice and true/false items their options in order", () => {
    expect(
      toInventoryItems([
        {
          position: 1,
          body: "Soru 1",
          competency_id: "c-a",
          question_type: "multiple_choice",
          question_options: [
            { label: "Sık sık", score: 4, position: 2 },
            { label: "Bazen", score: 2, position: 1 },
          ],
        },
        {
          position: 2,
          body: "Soru 2",
          competency_id: "c-b",
          question_type: "true_false",
          question_options: [
            { label: "Doğru", score: 1, position: 1 },
            { label: "Yanlış", score: 0, position: 2 },
          ],
        },
      ]),
    ).toEqual([
      {
        code: "Soru 1",
        competencyId: "c-a",
        scored: false,
        choices: [
          { label: "Bazen", score: 2 },
          { label: "Sık sık", score: 4 },
        ],
      },
      {
        code: "Soru 2",
        competencyId: "c-b",
        scored: false,
        choices: [
          { label: "Doğru", score: 1 },
          { label: "Yanlış", score: 0 },
        ],
      },
    ]);
  });
});

describe("toParticipants", () => {
  const now = new Date("2026-12-05T12:00:00Z");
  const user = (id: string, isActive = true) => ({ id, email: `${id}@example.com`, is_active: isActive });

  it("keeps active people whose role has not expired, each once", () => {
    expect(
      toParticipants(
        [
          { expires_at: null, users: user("a") },
          { expires_at: "2026-12-01T00:00:00Z", users: user("b") },
          { expires_at: "2027-01-01T00:00:00Z", users: user("c") },
          { expires_at: null, users: user("d", false) },
          { expires_at: null, users: null },
          { expires_at: null, users: user("a") },
        ],
        now,
      ),
    ).toEqual([
      { id: "a", email: "a@example.com" },
      { id: "c", email: "c@example.com" },
    ]);
  });
});

describe("toQuestionRefs", () => {
  it("maps each item code to its question and its options by score and by name", () => {
    expect(
      toQuestionRefs([
        {
          id: "q1",
          position: 1,
          body: "Soru 1",
          competency_id: "c-a",
          question_type: "scale",
          question_options: [
            { id: "o1", label: "1", score: 1, position: 1 },
            { id: "o2", label: "2", score: 2, position: 2 },
            { id: "o-na", label: "Bilmiyorum", score: null, position: 3 },
          ],
        },
      ]),
    ).toEqual({
      "Soru 1": {
        periodQuestionId: "q1",
        optionIdByScore: { 1: "o1", 2: "o2" },
        optionIdByLabel: { 1: "o1", 2: "o2", Bilmiyorum: "o-na" },
      },
    });
  });
});

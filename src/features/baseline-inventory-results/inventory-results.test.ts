import { describe, expect, it, vi } from "vitest";

import type { PeriodScoreRow } from "@/features/results/period-scores";

import {
  INVENTORY_RESULT_MESSAGES,
  SOURCE_LABEL,
  buildCompetencyGroups,
  buildSectionGroups,
  loadInventoryResults,
  type CompetencyRow,
  type InventoryQuestionRow,
  type LoadInventoryResultsDeps,
  type PeriodCommentRow,
} from "./inventory-results";

const PERIOD = { id: "period-1", title: "Başlangıç envanteri" };
const ADA = "11111111-1111-4111-8111-111111111111";
const CAN = "22222222-2222-4222-8222-222222222222";
const EMRE = "33333333-3333-4333-8333-333333333333";

const competencies: CompetencyRow[] = [
  { id: "c-code", name: "Kod kalitesi", type: "domain_specific" },
  { id: "c-talk", name: "İletişim", type: "common" },
  { id: "c-team", name: "Ekip çalışması", type: "common" },
  { id: "c-unused", name: "Kullanılmayan", type: "common" },
];

const questions: InventoryQuestionRow[] = [
  { id: "q1", body: "Fikrini açıkça söyler.", position: 1, competency_id: "c-talk", question_type: "scale", weight: 1 },
  { id: "q2", body: "Dinler.", position: 2, competency_id: "c-talk", question_type: "scale", weight: 3 },
  { id: "q3", body: "Kod incelemesi yapar.", position: 3, competency_id: "c-code", question_type: "scale", weight: 1 },
  { id: "q4", body: "Ekipte rolün nedir?", position: 4, competency_id: "c-team", question_type: "open_ended", weight: 1 },
  { id: "q5", body: "Yardım ister.", position: 5, competency_id: "c-team", question_type: "scale", weight: 1 },
];

function score(participant: string, question: string, competency: string, value: number, raterType = "self"): PeriodScoreRow {
  return {
    participant_id: participant,
    rater_type: raterType as PeriodScoreRow["rater_type"],
    rater_key: `${participant}-key`,
    competency_id: competency,
    period_question_id: question,
    score: value,
  };
}

const scores: PeriodScoreRow[] = [
  score(ADA, "q1", "c-talk", 2),
  score(ADA, "q2", "c-talk", 4),
  score(ADA, "q3", "c-code", 5),
  score(CAN, "q1", "c-talk", 1),
  // Not a self answer: never part of the inventory.
  score(ADA, "q3", "c-code", 1, "mentor"),
];

const comments: PeriodCommentRow[] = [
  { participant_id: ADA, competency_id: "c-team", rater_type: "self", texts: ["  Ekip lideri  ", " "] },
  { participant_id: CAN, competency_id: "c-team", rater_type: "self", texts: ["Başka kişi"] },
];

function makeDeps(overrides: Partial<LoadInventoryResultsDeps> = {}): LoadInventoryResultsDeps {
  return {
    getUserId: async () => "user-1",
    canReadResults: async () => true,
    getInventoryPeriod: async () => PERIOD,
    listInventoryAssignments: async () => [
      { ratee_id: ADA, status: "completed", completed_at: "2026-12-05T09:30:00Z" },
      { ratee_id: CAN, status: "completed", completed_at: "2026-12-05T09:30:00Z" },
      { ratee_id: EMRE, status: "pending", completed_at: null },
    ],
    listParticipants: async () => [
      { id: CAN, name: "Can", surname: "Demir" },
      { id: ADA, name: "Ada", surname: "Yılmaz" },
      { id: EMRE, name: "Emre", surname: "Kaya" },
    ],
    listQuestions: async () => questions,
    listCompetencies: async () => competencies,
    listScores: async () => scores,
    listComments: async () => comments,
    ...overrides,
  };
}

describe("loadInventoryResults", () => {
  it("checks the session and the permission before reading data", async () => {
    const getInventoryPeriod = vi.fn();
    expect(await loadInventoryResults(null, makeDeps({ getUserId: async () => null, getInventoryPeriod }))).toEqual({
      ok: false,
      message: INVENTORY_RESULT_MESSAGES.notLoggedIn,
    });
    expect(
      await loadInventoryResults(null, makeDeps({ canReadResults: async () => false, getInventoryPeriod })),
    ).toEqual({ ok: false, message: INVENTORY_RESULT_MESSAGES.forbidden });
    expect(getInventoryPeriod).not.toHaveBeenCalled();
  });

  it("says why there is nothing to show when no inventory period exists (AC4)", async () => {
    const result = await loadInventoryResults(ADA, makeDeps({ getInventoryPeriod: async () => null }));
    expect(result).toEqual({
      ok: true,
      data: { period: null, emptyMessage: INVENTORY_RESULT_MESSAGES.noPeriod, participants: [], selected: null },
    });
  });

  it("lists participants with an inventory assignment, by name, and reads no answers without a selection", async () => {
    const listScores = vi.fn();
    const result = await loadInventoryResults(null, makeDeps({ listScores }));
    if (!result.ok) throw new Error(result.message);
    expect(result.data.participants.map((option) => option.name)).toEqual(["Ada Yılmaz", "Can Demir", "Emre Kaya"]);
    expect(result.data.selected).toBeNull();
    expect(listScores).not.toHaveBeenCalled();
  });

  it("shows the source and the date of the result (AC3)", async () => {
    const result = await loadInventoryResults(ADA, makeDeps());
    if (!result.ok) throw new Error(result.message);
    const selected = result.data.selected;
    expect(selected?.status).toBe("ready");
    if (selected?.status !== "ready") return;
    expect(selected.sourceLabel).toBe(SOURCE_LABEL);
    expect(selected.dateLabel).toMatch(/05\.12\.2026/);
  });

  it("explains a participant without saved answers or without an import (AC4)", async () => {
    const pending = await loadInventoryResults(EMRE, makeDeps());
    if (!pending.ok) throw new Error(pending.message);
    expect(pending.data.selected).toEqual({
      status: "noResult",
      id: EMRE,
      name: "Emre Kaya",
      reason: INVENTORY_RESULT_MESSAGES.notCompleted,
    });

    const unknown = await loadInventoryResults("44444444-4444-4444-8444-444444444444", makeDeps());
    if (!unknown.ok) throw new Error(unknown.message);
    expect(unknown.data.selected).toMatchObject({ status: "noResult", reason: INVENTORY_RESULT_MESSAGES.notImported });
  });

  it("returns a generic message and logs when a query fails", async () => {
    const logError = vi.fn();
    const result = await loadInventoryResults(
      ADA,
      makeDeps({
        listScores: async () => {
          throw new Error("boom");
        },
        logError,
      }),
    );
    expect(result).toEqual({ ok: false, message: INVENTORY_RESULT_MESSAGES.loadFailed });
    expect(logError).toHaveBeenCalledOnce();
  });
});

describe("buildCompetencyGroups", () => {
  const groups = buildCompetencyGroups(ADA, questions, competencies, scores, comments);

  it("keeps common and domain-specific competencies apart, common first (AC2)", () => {
    expect(groups.map((group) => [group.label, group.competencies.map((competency) => competency.name)])).toEqual([
      ["Ortak yetkinlikler", ["Ekip çalışması", "İletişim"]],
      ["Alana özgü yetkinlikler", ["Kod kalitesi"]],
    ]);
  });

  it("scores competencies with question weights and only the participant's own answers (AC1)", () => {
    const [common, domain] = groups;
    // (2 × 1 + 4 × 3) / 4 = 3.5
    expect(common?.competencies.find((competency) => competency.id === "c-talk")?.score).toBe("3,5");
    // The mentor's 1 is not part of the inventory.
    expect(domain?.competencies[0]?.score).toBe("5,0");
  });

  it("shows each answer with its item code, and open answers under the competency", () => {
    const team = groups[0]?.competencies.find((competency) => competency.id === "c-team");
    expect(team?.texts).toEqual(["Ekip lideri"]);
    expect(team?.answers).toEqual([
      { code: "M4", body: "Ekipte rolün nedir?", answer: null, reason: null },
      { code: "M5", body: "Yardım ister.", answer: null, reason: INVENTORY_RESULT_MESSAGES.unscoredAnswer },
    ]);
    expect(groups[0]?.competencies.find((competency) => competency.id === "c-talk")?.answers[0]).toEqual({
      code: "M1",
      body: "Fikrini açıkça söyler.",
      answer: "2",
      reason: null,
    });
  });

  it("never shows a missing score as zero (AC4)", () => {
    const team = groups[0]?.competencies.find((competency) => competency.id === "c-team");
    expect(team?.score).toBeNull();
    expect(team?.reason).toBe(INVENTORY_RESULT_MESSAGES.noScoredAnswer);

    const empty = buildCompetencyGroups(EMRE, questions, competencies, scores, []);
    const allAnswers = empty.flatMap((group) => group.competencies.flatMap((competency) => competency.answers));
    expect(allAnswers.every((answer) => answer.answer === null && answer.reason !== null)).toBe(true);
    expect(empty.flatMap((group) => group.competencies).every((competency) => competency.score === null)).toBe(true);
  });
});

describe("buildSectionGroups (iteration inventory set)", () => {
  const setQuestion = (id: string, position: number, section: string, extra: Partial<InventoryQuestionRow> = {}) => ({
    id,
    body: `Soru ${position}`,
    position,
    competency_id: null,
    section,
    question_type: "multiple_choice",
    weight: 1,
    question_options: [{ score: 1 }, { score: 5 }],
    ...extra,
  });
  const setQuestions: InventoryQuestionRow[] = [
    setQuestion("s3", 3, "Tercihler", { question_options: [{ score: null }, { score: null }] }),
    setQuestion("s1", 1, "Beceriler"),
    setQuestion("s2", 2, "Beceriler"),
    setQuestion("s4", 4, "Beklentiler", { question_type: "open_ended", question_options: [] }),
  ];
  const setScore = (participant: string, question: string, value: number): PeriodScoreRow => ({
    ...score(participant, question, "", value),
    competency_id: null,
  });

  it("groups by section in form order and averages the scored questions equally", () => {
    const [group] = buildSectionGroups(
      ADA,
      setQuestions,
      [setScore(ADA, "s1", 2.33), setScore(ADA, "s2", 5), setScore(CAN, "s1", 1)],
      [
        { participant_id: ADA, competency_id: null, rater_type: "self", texts: [" Pratik yapmak "] },
        { participant_id: CAN, competency_id: null, rater_type: "self", texts: ["Başka kişi"] },
      ],
    );

    expect(group.competencies.map((c) => [c.name, c.score, c.reason])).toEqual([
      ["Beceriler", "3,7", null],
      ["Tercihler", null, INVENTORY_RESULT_MESSAGES.noScoredSection],
      ["Beklentiler", null, INVENTORY_RESULT_MESSAGES.noScoredSection],
      ["Yazılı cevaplar", null, null],
    ]);
    expect(group.competencies[0].answers[0].answer).toBe("2,33");
    expect(group.competencies[1].answers[0].reason).toBe(INVENTORY_RESULT_MESSAGES.notScoredQuestion);
    expect(group.competencies[3].texts).toEqual(["Pratik yapmak"]);
  });

  it("is empty for periods whose questions have competencies", () => {
    expect(buildSectionGroups(ADA, questions, scores, comments)).toEqual([]);
  });
});

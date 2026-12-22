import { describe, expect, it, vi } from "vitest";

import {
  pickLatest360,
  buildInventoryResult,
  countAnswerStatuses,
  INVENTORY_RESULT_MESSAGES,
  loadInventoryResults,
  type InventoryQuery,
  type InventoryQuestionRow,
  type LoadInventoryResultsDeps,
  type SectionScoreRow,
} from "./inventory-results";

const ADA = "11111111-1111-4111-8111-111111111111";
const CAN = "22222222-2222-4222-8222-222222222222";
const BASELINE = "b0000000-0000-4000-8000-000000000001";
const END = "e0000000-0000-4000-8000-000000000001";
const OLD_BASELINE = "b0000000-0000-4000-8000-000000000002";

const options = [
  { label: "Hiç", score: 1 },
  { label: "Bazen", score: 3 },
  { label: "Her zaman", score: 5 },
];

function question(
  position: number,
  section: string,
  extra: Partial<InventoryQuestionRow> = {},
): InventoryQuestionRow {
  return {
    id: `pq-${position}`,
    inventory_question_id: `iq-${position}`,
    body: `Soru ${position}`,
    position,
    section,
    question_type: "multiple_choice",
    allow_multiple: false,
    is_scored: true,
    options,
    ...extra,
  };
}

const questions: InventoryQuestionRow[] = [
  question(1, "Öz yönetim"),
  question(2, "Öz yönetim"),
  question(3, "Öz yönetim", { is_scored: false }),
  question(4, "İş birliği"),
  question(5, "Tercihler", { is_scored: false, allow_multiple: true, options: [] }),
  question(6, "Tercihler", { is_scored: false, question_type: "open_ended", options: [] }),
  question(7, "Teknik"),
];

const sectionScores: SectionScoreRow[] = [
  { section: "Öz yönetim", baseline_period_id: BASELINE, end_period_id: null, baseline_score: 3.5, end_score: null, compared_question_count: 0 },
  { section: "İş birliği", baseline_period_id: BASELINE, end_period_id: null, baseline_score: 5, end_score: null, compared_question_count: 0 },
  // Another period's row is not this inventory's.
  { section: "Teknik", baseline_period_id: OLD_BASELINE, end_period_id: null, baseline_score: 2, end_score: null, compared_question_count: 0 },
];

function build(overrides: Partial<Parameters<typeof buildInventoryResult>[0]> = {}) {
  return buildInventoryResult({
    kind: "baseline",
    periodId: BASELINE,
    completedAt: "2026-12-05T11:00:00Z",
    questions,
    sectionScores,
    questionScores: [
      { period_question_id: "pq-1", score: 3 },
      { period_question_id: "pq-2", score: 4 },
      { period_question_id: "pq-4", score: 5 },
    ],
    answerChanges: [
      { inventory_question_id: "iq-3", baseline_period_id: BASELINE, end_period_id: null, baseline_answers: ["Bazen"], end_answers: null },
      { inventory_question_id: "iq-5", baseline_period_id: BASELINE, end_period_id: null, baseline_answers: ["Frontend", "Tasarım"], end_answers: null },
    ],
    ...overrides,
  });
}

describe("buildInventoryResult", () => {
  it("shows the section scores the database gives, in form order (AC5)", () => {
    const result = build();
    expect(result.sections.map((section) => [section.name, section.score])).toEqual([
      ["Öz yönetim", 3.5],
      ["İş birliği", 5],
      ["Teknik", null],
    ]);
    expect(result.unscoredSections).toEqual(["Tercihler"]);
    expect(result.sourceLabel).toBe("Başlangıç envanteri");
    expect(result.sentAt).toBe("05.12.2026 14:00");
  });

  it("never shows a missing section score as 0 and says why (AC4)", () => {
    const teknik = build().sections.find((section) => section.name === "Teknik");
    expect(teknik?.score).toBeNull();
    expect(teknik?.reason).toContain("1 puanlı sorunun hiçbiri cevaplanmamış");
    expect(teknik?.reason).toContain("0 demek değildir");
  });

  it("does not claim the answers are empty when the database scored another form", () => {
    // Answers exist, but no section row belongs to this period.
    const result = build({ sectionScores: [] });
    const ozYonetim = result.sections.find((section) => section.name === "Öz yönetim");
    expect(ozYonetim?.score).toBeNull();
    expect(ozYonetim?.reason).toContain("Bu form için bölüm puanı hesaplanmadı");
    expect(ozYonetim?.reason).not.toContain("cevaplanmamış");
  });

  it("gives every answer a status (AC6)", () => {
    const rows = build().answers;
    expect(rows.map((row) => [row.body, row.answer, row.score, row.status])).toEqual([
      ["Soru 1", "Bazen", 3, "scored"],
      // A score no option has: the score stays, the label is unknown.
      ["Soru 2", null, 4, "scored"],
      ["Soru 3", "Bazen", null, "poDecision"],
      ["Soru 4", "Her zaman", 5, "scored"],
      ["Soru 5", "Frontend, Tasarım", null, "unscoredSection"],
      ["Soru 6", null, null, "unscoredSection"],
      ["Soru 7", null, null, "missing"],
    ]);
    expect(countAnswerStatuses(rows)).toEqual({ scored: 3, unscored: 3, missing: 1 });
  });

  it("marks a multi-select or open question in a scored section as an unscored question", () => {
    const rows = build({
      questions: [question(1, "Öz yönetim"), question(2, "Öz yönetim", { is_scored: false, question_type: "open_ended" })],
    }).answers;
    expect(rows[1].status).toBe("unscoredQuestion");
  });

  it("counts answered questions, scored or not", () => {
    const result = build();
    expect(result.questionCount).toBe(7);
    expect(result.answeredCount).toBe(5);
  });

  it("reads the end side for the end inventory and says when scores are paired", () => {
    const result = build({
      kind: "end",
      periodId: END,
      sectionScores: [
        { section: "Öz yönetim", baseline_period_id: BASELINE, end_period_id: END, baseline_score: 3.5, end_score: 4, compared_question_count: 2 },
      ],
      answerChanges: [
        { inventory_question_id: "iq-5", baseline_period_id: BASELINE, end_period_id: END, baseline_answers: ["Frontend"], end_answers: ["Backend"] },
      ],
    });
    expect(result.sourceLabel).toBe("Bitiş envanteri");
    expect(result.sections[0]).toMatchObject({ name: "Öz yönetim", score: 4 });
    expect(result.answers.find((row) => row.body === "Soru 5")?.answer).toBe("Backend");
    expect(result.pairedScores).toBe(true);
    expect(build().pairedScores).toBe(false);
  });

  it("puts a question without a section under 'Diğer'", () => {
    const result = build({ questions: [question(1, "x", { section: null })] });
    expect(result.sections.map((section) => section.name)).toEqual(["Diğer"]);
  });

  it("matches section names as the database stores them", () => {
    const result = build({
      questions: [question(1, "Liderlik ")],
      sectionScores: [
        { section: "Liderlik ", baseline_period_id: BASELINE, end_period_id: null, baseline_score: 4, end_score: null, compared_question_count: 0 },
      ],
    });
    expect(result.sections[0].score).toBe(4);
  });
});

// ---------------------------------------------------------------------------

const QUERY: InventoryQuery = { iterationId: null, squadId: null, participantId: null, tab: "baseline" };

function deps(overrides: Partial<LoadInventoryResultsDeps> = {}): LoadInventoryResultsDeps {
  return {
    getUserId: async () => "viewer",
    canReadResults: async () => true,
    listInventoryPeriods: async () => [
      { id: BASELINE, source: "baseline_inventory", status: "closed", iteration_id: 2, team_id: 89, starts_at: "2026-12-01T00:00:00Z" },
      { id: END, source: "end_inventory", status: "active", iteration_id: 2, team_id: 89, starts_at: "2026-12-20T00:00:00Z" },
      { id: OLD_BASELINE, source: "baseline_inventory", status: "closed", iteration_id: 1, team_id: 70, starts_at: "2026-09-01T00:00:00Z" },
    ],
    listIterations: async () => [
      { id: 1, name: "T-3.4" },
      { id: 2, name: "T-3.5" },
    ],
    listSquads: async () => [
      { id: 89, name: "Mobil" },
      { id: 70, name: "Web" },
    ],
    listSprints: async () => [
      { id: 20, name: "Sprint 1" },
      { id: 21, name: "Sprint 2" },
    ],
    listAssignments: async (periodId) =>
      periodId === BASELINE
        ? [
            { ratee_id: CAN, status: "completed", completed_at: "2026-12-05T11:00:00Z" },
            { ratee_id: ADA, status: "draft", completed_at: null },
          ]
        : [],
    listUsers: async () => [
      { id: CAN, name: "Can", surname: "Demir" },
      { id: ADA, name: "Ada", surname: "Yıldız" },
    ],
    listQuestions: async () => questions,
    listSectionScores: async () => sectionScores,
    listQuestionScores: async () => [{ period_question_id: "pq-1", score: 3 }],
    listAnswerChanges: async () => [],
    ...overrides,
  };
}

describe("loadInventoryResults", () => {
  it("checks the session and the permission before reading data (AC8)", async () => {
    const listInventoryPeriods = vi.fn();
    expect(await loadInventoryResults(QUERY, deps({ getUserId: async () => null, listInventoryPeriods }))).toEqual({
      ok: false,
      message: INVENTORY_RESULT_MESSAGES.notLoggedIn,
    });
    expect(await loadInventoryResults(QUERY, deps({ canReadResults: async () => false, listInventoryPeriods }))).toEqual({
      ok: false,
      message: INVENTORY_RESULT_MESSAGES.forbidden,
    });
    expect(listInventoryPeriods).not.toHaveBeenCalled();
  });

  it("shows an empty state when there is no inventory period", async () => {
    const result = await loadInventoryResults(QUERY, deps({ listInventoryPeriods: async () => [] }));
    expect(result.ok && result.data.emptyMessage).toBe(INVENTORY_RESULT_MESSAGES.noPeriod);
  });

  it("picks the newest iteration and its squad, and chooses nobody until a participant is picked", async () => {
    const result = await loadInventoryResults(QUERY, deps());
    if (!result.ok) throw new Error(result.message);
    expect(result.data.iterations).toEqual([
      { value: 2, label: "T-3.5" },
      { value: 1, label: "T-3.4" },
    ]);
    expect(result.data.squads).toEqual([{ value: 89, label: "Mobil" }]);
    expect(result.data.participants.map((option) => option.label)).toEqual(["Ada Yıldız", "Can Demir"]);
    expect(result.data.query).toEqual({ iterationId: 2, squadId: 89, participantId: null, tab: "baseline" });
    expect(result.data.result).toBeNull();
    // Picker badges: Ada has not sent the baseline, Can has.
    expect(result.data.participants.map((option) => option.completed)).toEqual([false, true]);
  });

  it("shows the not-completed message for a chosen participant without a sent form", async () => {
    const result = await loadInventoryResults({ ...QUERY, participantId: ADA }, deps());
    if (!result.ok) throw new Error(result.message);
    expect(result.data.result).toEqual({ ok: false, message: INVENTORY_RESULT_MESSAGES.notCompleted });
  });

  it("shows the chosen participant's result", async () => {
    const result = await loadInventoryResults({ ...QUERY, participantId: CAN }, deps());
    if (!result.ok || !result.data.result?.ok) throw new Error("no result");
    expect(result.data.result.data.sections[0]).toMatchObject({ name: "Öz yönetim", score: 3.5 });
  });

  it("falls back to the default when the chosen value is not offered", async () => {
    const result = await loadInventoryResults({ ...QUERY, iterationId: 1, squadId: 89, participantId: CAN }, deps());
    if (!result.ok) throw new Error(result.message);
    // Iteration 1 only has squad 70; its baseline has no assignments.
    expect(result.data.query).toMatchObject({ iterationId: 1, squadId: 70, participantId: null });
    expect(result.data.result).toEqual({ ok: false, message: INVENTORY_RESULT_MESSAGES.noParticipant });
  });

  it("opens on the squad with the newest inventory and lists squads by name", async () => {
    const result = await loadInventoryResults(
      QUERY,
      deps({
        listInventoryPeriods: async () => [
          { id: OLD_BASELINE, source: "baseline_inventory", status: "closed", iteration_id: 2, team_id: 70, starts_at: "2026-11-01T00:00:00Z" },
          { id: BASELINE, source: "baseline_inventory", status: "closed", iteration_id: 2, team_id: 89, starts_at: "2026-12-01T00:00:00Z" },
        ],
        listSquads: async () => [
          { id: 89, name: "Zeta" },
          { id: 70, name: "Alfa" },
        ],
      }),
    );
    if (!result.ok) throw new Error(result.message);
    expect(result.data.squads.map((option) => option.label)).toEqual(["Alfa", "Zeta"]);
    expect(result.data.query.squadId).toBe(89);
  });

  it("picks the same period as the database when two start at the same time", async () => {
    const listAssignments = vi.fn(async () => []);
    await loadInventoryResults(
      QUERY,
      deps({
        listInventoryPeriods: async () => [
          { id: OLD_BASELINE, source: "baseline_inventory", status: "closed", iteration_id: 2, team_id: 89, starts_at: "2026-12-01T00:00:00Z" },
          { id: BASELINE, source: "baseline_inventory", status: "closed", iteration_id: 2, team_id: 89, starts_at: "2026-12-01T00:00:00Z" },
        ],
        listAssignments,
      }),
    );
    // Larger id first, like "order by starts_at desc, id desc".
    expect(listAssignments).toHaveBeenCalledWith(OLD_BASELINE);
  });

  it("says when the participant has no end inventory assignment", async () => {
    const result = await loadInventoryResults(
      { ...QUERY, participantId: CAN, tab: "end" },
      deps({
        listInventoryPeriods: async () => [
          { id: BASELINE, source: "baseline_inventory", status: "closed", iteration_id: 2, team_id: 89, starts_at: "2026-12-01T00:00:00Z" },
          { id: END, source: "end_inventory", status: "closed", iteration_id: 2, team_id: 89, starts_at: "2026-12-20T00:00:00Z" },
        ],
      }),
    );
    expect(result.ok && result.data.result).toEqual({ ok: false, message: INVENTORY_RESULT_MESSAGES.notAssigned });
  });

  it("shows one sprint's baseline and end together when the squad has several", async () => {
    const row = (id: string, source: string, sprint: number, day: string) => ({
      id, source, status: "closed", iteration_id: 2, team_id: 89, sprint_id: sprint, starts_at: `2026-12-${day}T00:00:00Z`,
    });
    const listAssignments = vi.fn(async () => [{ ratee_id: CAN, status: "completed", completed_at: null }]);
    const twoSprints = deps({
      listInventoryPeriods: async () => [
        row(OLD_BASELINE, "baseline_inventory", 20, "01"),
        row(END, "end_inventory", 20, "03"),
        row(BASELINE, "baseline_inventory", 21, "05"),
      ],
      listAssignments,
    });
    const newest = await loadInventoryResults({ ...QUERY, participantId: CAN, tab: "end" }, twoSprints);
    if (!newest.ok) throw new Error(newest.message);
    expect(newest.data.sprints.map((option) => option.label)).toEqual(["Sprint 2", "Sprint 1"]);
    expect(newest.data.query.sprintId).toBe(21);
    // Sprint 1's end inventory is not Sprint 2's.
    expect(newest.data.result).toEqual({ ok: false, message: INVENTORY_RESULT_MESSAGES.noEndPeriod });

    const first = await loadInventoryResults({ ...QUERY, sprintId: 20, participantId: CAN, tab: "end" }, twoSprints);
    expect(first.ok && first.data.result?.ok).toBe(true);
    expect(listAssignments).toHaveBeenLastCalledWith(END);
  });

  it("says why the end tab has no result", async () => {
    const open = await loadInventoryResults({ ...QUERY, participantId: CAN, tab: "end" }, deps());
    expect(open.ok && open.data.result).toEqual({ ok: false, message: INVENTORY_RESULT_MESSAGES.notClosed });

    const none = await loadInventoryResults(
      { ...QUERY, participantId: CAN, tab: "end" },
      deps({
        listInventoryPeriods: async () => [
          { id: BASELINE, source: "baseline_inventory", status: "closed", iteration_id: 2, team_id: 89, starts_at: null },
        ],
      }),
    );
    expect(none.ok && none.data.result).toEqual({ ok: false, message: INVENTORY_RESULT_MESSAGES.noEndPeriod });
  });

  it("uses the baseline for the raw answers tab", async () => {
    const listQuestions = vi.fn(async () => questions);
    await loadInventoryResults({ ...QUERY, participantId: CAN, tab: "answers" }, deps({ listQuestions }));
    expect(listQuestions).toHaveBeenCalledWith(BASELINE);
  });

  it("says when the questions do not come from a question set", async () => {
    const result = await loadInventoryResults({ ...QUERY, participantId: CAN }, deps({ listQuestions: async () => [] }));
    expect(result.ok && result.data.result).toEqual({ ok: false, message: INVENTORY_RESULT_MESSAGES.noQuestions });
  });

  it("logs an unexpected error and shows a plain message", async () => {
    const logError = vi.fn();
    const result = await loadInventoryResults(
      { ...QUERY, participantId: CAN },
      deps({ listSectionScores: async () => [{ wrong: true }], logError }),
    );
    expect(result).toEqual({ ok: false, message: INVENTORY_RESULT_MESSAGES.loadFailed });
    expect(logError).toHaveBeenCalledOnce();
  });
});

describe("pickLatest360 (TV3 E2)", () => {
  it("takes the newest published period and skips rows without a date", () => {
    expect(
      pickLatest360([
        { score: 4.1, period: { title: "Sprint 2", published_at: "2026-12-10T10:00:00Z" } },
        { score: 4.8, period: { title: "Sprint 3", published_at: "2026-12-18T19:00:00Z" } },
        { score: 2, period: { title: "Taslak", published_at: null } },
        { score: 1, period: null },
      ]),
    ).toEqual({ score: 4.8, periodTitle: "Sprint 3" });
  });

  it("returns null without published rows", () => {
    expect(pickLatest360([])).toBeNull();
  });
});

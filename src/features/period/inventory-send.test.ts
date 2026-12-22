import { describe, expect, it, vi } from "vitest";

import type { InventoryDraftPlan } from "./inventory-create";
import {
  assignInventory,
  INVENTORY_SEND_MESSAGES,
  sendInventory,
  type AssignInventoryDeps,
  type SendInventoryDeps,
} from "./inventory-send";

const PERIOD = "00000000-0000-4000-8000-000000000101";
const A = "00000000-0000-4000-8000-000000000201";
const B = "00000000-0000-4000-8000-000000000202";
const MENTOR = "00000000-0000-4000-8000-000000000203";
const LEFT = "00000000-0000-4000-8000-000000000204";
const Q1 = "00000000-0000-4000-8000-000000000301";

function assignDeps(overrides: Partial<AssignInventoryDeps> = {}) {
  return {
    authorize: vi.fn<AssignInventoryDeps["authorize"]>(async () => ({ ok: true, userId: "u" })),
    getPeriod: vi.fn<AssignInventoryDeps["getPeriod"]>(async () => ({ source: "end_inventory", status: "draft", teamId: 7 })),
    listSquadMembers: vi.fn<AssignInventoryDeps["listSquadMembers"]>(async () => [
      { userId: A, memberRole: "uye", leftOn: null },
      { userId: B, memberRole: "uye", leftOn: null },
      { userId: MENTOR, memberRole: "mentor", leftOn: null },
      { userId: LEFT, memberRole: "uye", leftOn: "2026-12-01" },
    ]),
    setQuestions: vi.fn<AssignInventoryDeps["setQuestions"]>(async () => {}),
    hasMultipleChoiceQuestions: vi.fn<AssignInventoryDeps["hasMultipleChoiceQuestions"]>(async () => false),
    insertAssignments: vi.fn<AssignInventoryDeps["insertAssignments"]>(async (_id, rows) => rows.length),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("assignInventory", () => {
  it("gives each selected person their own form, once", async () => {
    const deps = assignDeps();
    expect(await assignInventory({ periodId: PERIOD, participantIds: [A, A], questionIds: null }, deps)).toEqual({ ok: true, data: { created: 1 } });
    expect(deps.insertAssignments).toHaveBeenCalledWith(PERIOD, [
      { rater_id: A, ratee_id: A, rater_type: "self", rater_team_id: 7, ratee_team_id: 7 },
    ]);
  });

  it.each([
    ["no permission", { authorize: async () => ({ ok: false as const, message: "Yetki yok" }) }, [A], "Yetki yok"],
    ["a sprint evaluation", { getPeriod: async () => ({ source: "system", status: "draft", teamId: 7 }) }, [A], INVENTORY_SEND_MESSAGES.notFound],
    ["a started inventory", { getPeriod: async () => ({ source: "end_inventory", status: "active", teamId: 7 }) }, [A], INVENTORY_SEND_MESSAGES.notDraft],
    ["a mentor", {}, [A, MENTOR], INVENTORY_SEND_MESSAGES.notMembers],
    ["someone who left", {}, [LEFT], INVENTORY_SEND_MESSAGES.notMembers],
    ["several-answers questions", { hasMultipleChoiceQuestions: async () => true }, [A], INVENTORY_SEND_MESSAGES.multipleChoice],
    ["nobody selected", {}, [], INVENTORY_SEND_MESSAGES.notFound],
  ])("refuses %s", async (_name, overrides, participantIds, message) => {
    const deps = assignDeps(overrides as Partial<AssignInventoryDeps>);
    expect(await assignInventory({ periodId: PERIOD, participantIds, questionIds: null }, deps)).toEqual({ ok: false, message });
    expect(deps.insertAssignments).not.toHaveBeenCalled();
  });

  it("keeps only the picked questions in a baseline; an end inventory's are never set", async () => {
    const baseline = { getPeriod: async () => ({ source: "baseline_inventory", status: "draft", teamId: 7 }) };
    const deps = assignDeps(baseline);
    expect((await assignInventory({ periodId: PERIOD, participantIds: [A], questionIds: [Q1] }, deps)).ok).toBe(true);
    expect(deps.setQuestions).toHaveBeenCalledWith(PERIOD, [Q1]);

    const end = assignDeps();
    await assignInventory({ periodId: PERIOD, participantIds: [A], questionIds: [Q1] }, end);
    expect(end.setQuestions).not.toHaveBeenCalled();

    const none = assignDeps(baseline);
    expect(await assignInventory({ periodId: PERIOD, participantIds: [A], questionIds: [] }, none)).toEqual({
      ok: false,
      message: INVENTORY_SEND_MESSAGES.noQuestions,
    });
  });

  it("shows the database's own message when the picked questions changed meanwhile", async () => {
    const deps = assignDeps({
      getPeriod: async () => ({ source: "baseline_inventory", status: "draft", teamId: 7 }),
      setQuestions: async () => Promise.reject(Object.assign(new Error("Soru artık sette yok."), { code: "P0001" })),
    });
    expect(await assignInventory({ periodId: PERIOD, participantIds: [A], questionIds: [Q1] }, deps)).toEqual({
      ok: false,
      message: "Soru artık sette yok.",
    });
    expect(deps.insertAssignments).not.toHaveBeenCalled();
  });

  it("hides a database error", async () => {
    const deps = assignDeps({ insertAssignments: async () => Promise.reject(new Error("db")) });
    expect(await assignInventory({ periodId: PERIOD, participantIds: [A], questionIds: null }, deps)).toEqual({
      ok: false,
      message: INVENTORY_SEND_MESSAGES.unexpected,
    });
    expect(deps.logError).toHaveBeenCalled();
  });
});

describe("sendInventory", () => {
  const input = {} as InventoryDraftPlan["input"];
  const plan: InventoryDraftPlan[] = [
    { squadId: 1, squadName: "Bir", participantIds: [A], questionIds: [Q1], input },
    { squadId: 2, squadName: "İki", participantIds: [B], questionIds: [Q1], input },
  ];
  const sendDeps = (overrides: Partial<SendInventoryDeps> = {}) => {
    let n = 0;
    return {
      createPeriod: vi.fn<SendInventoryDeps["createPeriod"]>(async () => ({ ok: true, data: { id: `p${++n}` } })),
      updatePeriod: vi.fn<SendInventoryDeps["updatePeriod"]>(async (id) => ({ ok: true, data: { id } })),
      assign: vi.fn<SendInventoryDeps["assign"]>(async () => ({ ok: true, data: undefined })),
      startPeriod: vi.fn<SendInventoryDeps["startPeriod"]>(async () => ({ ok: true, data: { notifyFailed: false } })),
      ...overrides,
    };
  };

  it("creates, assigns and starts squad by squad", async () => {
    const deps = sendDeps();
    expect(await sendInventory(plan, deps)).toEqual({
      sent: [
        { squadName: "Bir", periodId: "p1", count: 1 },
        { squadName: "İki", periodId: "p2", count: 1 },
      ],
      problems: [],
      createdCount: 2,
    });
    expect(deps.assign).toHaveBeenNthCalledWith(2, { periodId: "p2", participantIds: [B], questionIds: [Q1] });
  });

  it("uses the squad's draft instead of making a period", async () => {
    const deps = sendDeps();
    const outcome = await sendInventory([{ ...plan[0], draftPeriodId: "d1" }, plan[1]], deps);
    expect(outcome.sent.map((item) => item.periodId)).toEqual(["d1", "p1"]);
    expect(deps.updatePeriod).toHaveBeenCalledExactlyOnceWith("d1", input);
    expect(deps.createPeriod).toHaveBeenCalledTimes(1);
    expect(deps.assign).toHaveBeenNthCalledWith(1, { periodId: "d1", participantIds: [A], questionIds: [Q1] });
  });

  it("points to the draft that could not be used, and goes on", async () => {
    const deps = sendDeps({ updatePeriod: vi.fn<SendInventoryDeps["updatePeriod"]>(async () => ({ ok: false, message: "Taslak değil." })) });
    const outcome = await sendInventory([{ ...plan[0], draftPeriodId: "d1" }, plan[1]], deps);
    expect(outcome.problems).toEqual([{ squadName: "Bir", message: "Taslak değil.", periodId: "d1" }]);
    expect(outcome.sent.map((item) => item.squadName)).toEqual(["İki"]);
  });

  it("does not start a period whose form could not be assigned, and goes on", async () => {
    const deps = sendDeps({
      assign: vi
        .fn<SendInventoryDeps["assign"]>()
        .mockResolvedValueOnce({ ok: false, message: "Atanamadı" })
        .mockResolvedValue({ ok: true, data: undefined }),
    });
    const outcome = await sendInventory(plan, deps);
    expect(outcome.problems).toEqual([{ squadName: "Bir", message: "Atanamadı", periodId: "p1" }]);
    expect(outcome.sent.map((item) => item.squadName)).toEqual(["İki"]);
    expect(outcome.createdCount).toBe(2);
    expect(deps.startPeriod).toHaveBeenCalledTimes(1);
  });

  it("points to the period that already exists", async () => {
    const deps = sendDeps({
      createPeriod: vi.fn<SendInventoryDeps["createPeriod"]>(async () => ({ ok: false, message: "Zaten var.", existingPeriodId: "p0" })),
    });
    const outcome = await sendInventory(plan, deps);
    expect(outcome).toMatchObject({ sent: [], createdCount: 0 });
    expect(outcome.problems[0]).toEqual({ squadName: "Bir", message: "Zaten var.", periodId: "p0" });
    expect(deps.assign).not.toHaveBeenCalled();
  });
});

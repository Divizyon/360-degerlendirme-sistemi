import { describe, expect, it, vi } from "vitest";

import {
  deleteEvaluationDraft,
  DRAFT_MESSAGES,
  draftResumeHref,
  draftStepLabel,
  inventoryDraftTitle,
  parseDraftPayload,
  saveEvaluationDraft,
  sprintDraftTitle,
  standaloneDraftTitle,
  toDraftSummary,
  toOpenedDraft,
  type DraftRow,
  type SaveDraftDeps,
} from "./evaluation-drafts";

const ID = "6b1d2f3a-4c5e-4f60-8a71-92b3c4d5e6f7";
const USER = "0f9e8d7c-6b5a-4433-9221-100f0e0d0c0b";

const SPRINT_PAYLOAD = {
  sprintIds: [12],
  types: ["self", "teammate"],
  peerCount: 3,
  formChoices: { teammate: "bank" },
  schedule: { startsOn: "2026-12-20", endsOn: "2026-12-27", autoSend: true, sendReminders: true },
  scheduleTouched: false,
};

const row = (overrides: Partial<DraftRow> = {}): DraftRow => ({
  id: ID,
  kind: "sprint",
  iteration_id: 8,
  step: 3,
  payload: SPRINT_PAYLOAD,
  title: "Sprint 3",
  version: 2,
  created_by: USER,
  updated_by: USER,
  created_at: "2026-12-21T10:00:00Z",
  updated_at: "2026-12-21T11:32:00Z",
  ...overrides,
});

describe("labels and links", () => {
  it("names the step a draft stopped at", () => {
    expect(draftStepLabel("sprint", 3)).toBe("Formlar adımında");
    expect(draftStepLabel("inventory", 1)).toBe("Katılımcılar adımında");
    expect(draftStepLabel("standalone", 0)).toBe("Tek ekran");
    expect(draftStepLabel("sprint", 99)).toBe("Başlangıçta");
  });

  it("opens the flow on the draft, with its iteration", () => {
    expect(draftResumeHref({ id: ID, kind: "sprint", iterationId: 8 })).toBe(`/donemler/yeni?tur=sprint&donem=8&taslak=${ID}`);
    expect(draftResumeHref({ id: ID, kind: "standalone" })).toBe(`/donemler/yeni?tur=bagimsiz&taslak=${ID}`);
    expect(draftResumeHref({ id: ID, kind: "inventory", iterationId: null })).toBe(`/donemler/yeni?tur=envanter&taslak=${ID}`);
  });

  it("titles drafts from what was entered", () => {
    expect(sprintDraftTitle([])).toBe("Sprint değerlendirmesi");
    expect(sprintDraftTitle(["Sprint 3", "Sprint 4"])).toBe("Sprint 3, Sprint 4");
    expect(sprintDraftTitle(["S1", "S2", "S3", "S4", "S5"])).toBe("S1, S2, S3 +2");
    expect(standaloneDraftTitle("  ", "Ana Envanter")).toBe("Ana Envanter");
    expect(standaloneDraftTitle("Ekip anketi", null)).toBe("Ekip anketi");
    expect(standaloneDraftTitle("", null)).toBe("Sprintten bağımsız değerlendirme");
    expect(inventoryDraftTitle("end_inventory")).toBe("Bitiş envanteri");
    expect(inventoryDraftTitle(null)).toBe("Envanter testi");
  });
});

describe("rows", () => {
  it("makes a list row with the updater's name", () => {
    const summary = toDraftSummary(row(), new Map([[USER, "Ayşe Yılmaz"]]));
    expect(summary).toMatchObject({
      kindLabel: "Sprint değerlendirmesi",
      title: "Sprint 3",
      stepLabel: "Formlar adımında",
      updatedByName: "Ayşe Yılmaz",
      href: `/donemler/yeni?tur=sprint&donem=8&taslak=${ID}`,
    });
    expect(toDraftSummary(row({ updated_by: null, title: "" }), new Map()).updatedByName).toBeNull();
    expect(toDraftSummary(row({ title: "" }), new Map()).title).toBe("Sprint değerlendirmesi");
  });

  it("opens a draft only in its own flow and only with a payload that still fits", () => {
    expect(toOpenedDraft(row(), "sprint")).toMatchObject({ id: ID, step: 3, version: 2, iterationId: 8 });
    expect(toOpenedDraft(row(), "inventory")).toBeNull();
    expect(toOpenedDraft(row({ payload: { sprintIds: "x" } }), "sprint")).toBeNull();
    expect(parseDraftPayload("inventory", { selectedIds: [], source: null, startsOn: "", endsOn: "" })).not.toBeNull();
  });
});

describe("saveEvaluationDraft", () => {
  function deps(overrides: Partial<SaveDraftDeps> = {}): SaveDraftDeps {
    return {
      authorize: async () => ({ ok: true, userId: USER }),
      insert: vi.fn(async () => row({ version: 1 })),
      update: vi.fn(async () => row({ version: 3 })),
      exists: vi.fn(async () => true),
      ...overrides,
    };
  }
  const input = { kind: "sprint", step: 3, iterationId: 8, title: "Sprint 3", payload: SPRINT_PAYLOAD };

  it("inserts a new draft as the signed-in user", async () => {
    const d = deps();
    expect(await saveEvaluationDraft(input, d)).toEqual({
      ok: true,
      data: { id: ID, version: 1, updatedAt: "2026-12-21T11:32:00Z" },
    });
    expect(d.insert).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "sprint", step: 3, iteration_id: 8, created_by: USER, updated_by: USER }),
    );
  });

  it("updates from the version it was read at and moves the version on", async () => {
    const d = deps();
    const result = await saveEvaluationDraft({ ...input, id: ID, version: 2 }, d);
    expect(result).toMatchObject({ ok: true, data: { version: 3 } });
    expect(d.update).toHaveBeenCalledWith(ID, 2, expect.objectContaining({ version: 3, updated_by: USER }));
  });

  it("reports a conflict when someone else saved, and notFound when it was deleted", async () => {
    expect(await saveEvaluationDraft({ ...input, id: ID, version: 2 }, deps({ update: async () => null }))).toEqual({
      ok: false,
      reason: "conflict",
      message: DRAFT_MESSAGES.conflict,
    });
    expect(
      await saveEvaluationDraft({ ...input, id: ID, version: 2 }, deps({ update: async () => null, exists: async () => false })),
    ).toEqual({ ok: false, reason: "notFound", message: DRAFT_MESSAGES.notFound });
  });

  it("checks the permission before anything and refuses a bad payload", async () => {
    const d = deps({ authorize: async () => ({ ok: false, message: "Yetkiniz yok." }) });
    expect(await saveEvaluationDraft(input, d)).toEqual({ ok: false, reason: "denied", message: "Yetkiniz yok." });
    expect(d.insert).not.toHaveBeenCalled();

    const bad = deps();
    expect(await saveEvaluationDraft({ ...input, payload: { ...SPRINT_PAYLOAD, types: ["nope"] } }, bad)).toMatchObject({
      reason: "invalid",
    });
    expect(await saveEvaluationDraft({ ...input, id: ID }, bad)).toMatchObject({ reason: "invalid" });
    expect(bad.insert).not.toHaveBeenCalled();
  });

  it("turns a database error into a message without details", async () => {
    const logError = vi.fn();
    const result = await saveEvaluationDraft(
      input,
      deps({
        insert: async () => {
          throw new Error("db");
        },
        logError,
      }),
    );
    expect(result).toEqual({ ok: false, reason: "error", message: DRAFT_MESSAGES.unexpected });
    expect(logError).toHaveBeenCalledOnce();
  });
});

describe("deleteEvaluationDraft", () => {
  it("deletes after the permission check; a bad id deletes nothing", async () => {
    const remove = vi.fn(async () => {});
    expect(await deleteEvaluationDraft({ id: ID }, { authorize: async () => ({ ok: true }), remove })).toEqual({
      ok: true,
      data: undefined,
    });
    expect(remove).toHaveBeenCalledWith(ID);
    expect(await deleteEvaluationDraft({ id: "x" }, { authorize: async () => ({ ok: true }), remove })).toEqual({
      ok: false,
      message: DRAFT_MESSAGES.deleteFailed,
    });
    const denied = vi.fn();
    expect(
      await deleteEvaluationDraft({ id: ID }, { authorize: async () => ({ ok: false, message: "Yetkiniz yok." }), remove: denied }),
    ).toEqual({ ok: false, message: "Yetkiniz yok." });
    expect(denied).not.toHaveBeenCalled();
  });
});

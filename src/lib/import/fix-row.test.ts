import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import type { SavedRow } from "./import-flow";
import {
  FIX_ROW_MESSAGES,
  fixImportRowWith,
  type FixRowOptions,
  type FixRowStore,
  type ImportRowUpdate,
  type StoredImportRow,
} from "./fix-row";
import { participantEmail, score } from "./rules";
import type { ImportIssue } from "./types";

const ROW_ID = "22222222-2222-4222-8222-222222222222";
const ACTOR = "actor-1";
const PARTICIPANTS = [{ id: "p-ayse", email: "ayse@example.com" }];

const columns = {
  email: { header: "E-posta", required: true },
  score: { header: "Puan", required: true },
  note: { header: "Not", required: false },
};
const schema = z.object({
  email: participantEmail(PARTICIPANTS),
  score: score(),
  note: z.string().optional(),
});
type Row = z.output<typeof schema>;

function storedRow(overrides: Partial<StoredImportRow> = {}): StoredImportRow {
  return {
    id: ROW_ID,
    importId: "import-1",
    rowNumber: 4,
    raw: { "E-posta": "yok@example.com", Puan: "3", Not: "" },
    status: "unmatched",
    issues: [{ column: "E-posta", message: "bulunamadı", severity: "error", kind: "Eşleşmedi" }],
    correctionNote: null,
    correctedBy: null,
    correctedAt: null,
    import: { kind: "baseline_inventory", periodId: "period-1", status: "done" },
    ...overrides,
  };
}

function makeStore(row: StoredImportRow | null = storedRow(), claim = true) {
  return {
    getRow: vi.fn(async () => row),
    claimRow: vi.fn<FixRowStore["claimRow"]>(async () => claim),
    restoreRow: vi.fn<FixRowStore["restoreRow"]>(async () => {}),
    logCorrection: vi.fn<FixRowStore["logCorrection"]>(async () => {}),
    now: () => new Date("2026-12-06T12:00:00Z"),
  };
}

function makeOptions(overrides: Partial<FixRowOptions<keyof typeof columns, Row>> = {}) {
  return {
    kind: "baseline_inventory" as const,
    columns,
    schema,
    apply: vi.fn<(row: SavedRow<Row>) => Promise<void>>(async () => {}),
    ...overrides,
  };
}

const PICK_AYSE = { importRowId: ROW_ID, cells: { "E-posta": "ayse@example.com" } };

describe("fixImportRowWith", () => {
  it("matches the person, writes the row with the import's code and marks it resolved (AC1, AC2)", async () => {
    const store = makeStore();
    const options = makeOptions();

    const result = await fixImportRowWith(store, { ...PICK_AYSE, note: " listeden seçildi " }, options, ACTOR);

    expect(result.ok).toBe(true);
    expect(store.claimRow).toHaveBeenCalledWith(ROW_ID, ["unmatched", "invalid"], {
      raw: { "E-posta": "ayse@example.com", Puan: "3", Not: "" },
      status: "resolved",
      issues: [expect.objectContaining({ column: "Not", severity: "info" })],
      correction_note: "listeden seçildi",
      corrected_by: ACTOR,
      corrected_at: "2026-12-06T12:00:00.000Z",
    });
    expect(options.apply).toHaveBeenCalledWith({
      rowNumber: 4,
      data: { email: "p-ayse", score: 3 },
      cells: { "E-posta": "ayse@example.com", Puan: "3", Not: "" },
      importRowId: ROW_ID,
    });
    expect(store.logCorrection).toHaveBeenCalledWith({
      period_id: "period-1",
      entity: "import_rows",
      entity_id: ROW_ID,
      action: "correct",
      old_value: { "E-posta": "yok@example.com" },
      new_value: { "E-posta": "ayse@example.com" },
      reason: "listeden seçildi",
      actor_id: ACTOR,
    });
  });

  it("fills a missing required field (AC1)", async () => {
    const store = makeStore(
      storedRow({ status: "invalid", raw: { "E-posta": "ayse@example.com", Puan: "" } }),
    );
    const options = makeOptions();

    const result = await fixImportRowWith(store, { importRowId: ROW_ID, cells: { puan: "5" } }, options, ACTOR);

    expect(result.ok).toBe(true);
    expect(options.apply).toHaveBeenCalledWith(expect.objectContaining({ data: { email: "p-ayse", score: 5 } }));
    // The header is matched without case, and the file's own spelling is kept.
    expect(store.claimRow.mock.calls[0]?.[2].raw).toEqual({ "E-posta": "ayse@example.com", Puan: "5" });
  });

  it("changes nothing when the row is still not valid (AC4)", async () => {
    const store = makeStore();
    const options = makeOptions();

    const result = await fixImportRowWith(
      store,
      { importRowId: ROW_ID, cells: { "E-posta": "baska@example.com" } },
      options,
      ACTOR,
    );

    expect(result).toMatchObject({ ok: false, reason: "invalid", message: FIX_ROW_MESSAGES.stillInvalid });
    expect(result.ok === false && result.reason === "invalid" && result.issues[0]?.column).toBe("E-posta");
    expect(store.claimRow).not.toHaveBeenCalled();
    expect(options.apply).not.toHaveBeenCalled();
  });

  it("runs the import's own classify and keeps a left-out row unchanged", async () => {
    const store = makeStore();
    const duplicate: ImportIssue = {
      rowNumber: 4,
      column: "E-posta",
      message: "Bu katılımcının envanteri zaten var.",
      severity: "warning",
    };
    const options = makeOptions({ classify: vi.fn(async () => [duplicate]) });

    const result = await fixImportRowWith(store, PICK_AYSE, options, ACTOR);

    expect(result).toMatchObject({ ok: false, reason: "invalid" });
    expect(options.classify).toHaveBeenCalledWith([expect.objectContaining({ rowNumber: 4 })]);
    expect(store.claimRow).not.toHaveBeenCalled();
  });

  it("does not import a row twice when it was fixed in the meantime (AC3)", async () => {
    const store = makeStore(storedRow(), false);
    const options = makeOptions();

    expect(await fixImportRowWith(store, PICK_AYSE, options, ACTOR)).toEqual({
      ok: false,
      reason: "not_fixable",
      message: FIX_ROW_MESSAGES.notFixable,
    });
    expect(options.apply).not.toHaveBeenCalled();
  });

  it.each(["resolved", "valid", "skipped"] as const)("refuses a %s row", async (status) => {
    const store = makeStore(storedRow({ status }));
    expect(await fixImportRowWith(store, PICK_AYSE, makeOptions(), ACTOR)).toMatchObject({
      ok: false,
      reason: "not_fixable",
    });
    expect(store.claimRow).not.toHaveBeenCalled();
  });

  it("puts the row back when the import's code fails", async () => {
    const original = storedRow();
    const store = makeStore(original);
    const options = makeOptions({ apply: vi.fn(async () => Promise.reject(new Error("db down"))) });

    await expect(fixImportRowWith(store, PICK_AYSE, options, ACTOR)).rejects.toThrow("db down");
    const restored: ImportRowUpdate = {
      raw: original.raw,
      status: "unmatched",
      issues: original.issues,
      correction_note: null,
      corrected_by: null,
      corrected_at: null,
    };
    expect(store.restoreRow).toHaveBeenCalledWith(ROW_ID, restored);
    expect(store.logCorrection).not.toHaveBeenCalled();
  });

  it("ignores cells that are not columns of the import", async () => {
    const store = makeStore();
    await fixImportRowWith(store, { importRowId: ROW_ID, cells: { ...PICK_AYSE.cells, Gizli: "x" } }, makeOptions(), ACTOR);
    expect(store.claimRow.mock.calls[0]?.[2].raw).not.toHaveProperty("Gizli");
  });

  it("treats a row of another import kind, or a bad id, as not found", async () => {
    const otherKind = makeStore(storedRow({ import: { kind: "peer_import", periodId: null, status: "done" } }));
    expect(await fixImportRowWith(otherKind, PICK_AYSE, makeOptions(), ACTOR)).toMatchObject({ reason: "not_found" });

    const store = makeStore();
    expect(await fixImportRowWith(store, { importRowId: "abc", cells: {} }, makeOptions(), ACTOR)).toMatchObject({
      reason: "not_found",
    });
    expect(store.getRow).not.toHaveBeenCalled();

    expect(await fixImportRowWith(makeStore(null), PICK_AYSE, makeOptions(), ACTOR)).toMatchObject({
      reason: "not_found",
    });
  });

  it("refuses while the import is not done", async () => {
    const store = makeStore(storedRow({ import: { kind: "baseline_inventory", periodId: null, status: "processing" } }));
    expect(await fixImportRowWith(store, PICK_AYSE, makeOptions(), ACTOR)).toEqual({
      ok: false,
      reason: "import_not_done",
      message: FIX_ROW_MESSAGES.importNotDone,
    });
  });

  it("rejects a note that is too long", async () => {
    const result = await fixImportRowWith(makeStore(), { ...PICK_AYSE, note: "x".repeat(501) }, makeOptions(), ACTOR);
    expect(result).toMatchObject({ ok: false, reason: "input", message: FIX_ROW_MESSAGES.noteTooLong });
  });
});

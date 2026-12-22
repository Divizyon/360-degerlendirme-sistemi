import { describe, expect, it, vi } from "vitest";

import { QUESTION_SET_MESSAGES } from "@/features/inventory-questions/question-set";

import { INVENTORY_SAVE_MESSAGES, type SaveInventoryImportDeps, saveInventoryQuestionImport } from "./save";

const IMPORT_ID = "0b6f3a52-1c1e-4a39-9a51-2f7c1c0d8e11";
const input = { importId: IMPORT_ID, iterationId: 12, fileName: "envanter.csv" };
const file = ["Bölüm;Soru metni;Cevap türü;Seçenekler", "İletişim;Fikrimi açıkça söylerim.;Puanlı;\"Az=1; Çok=5\"", "Genel;Beklentin nedir?;Açık uçlu;", "Genel;;Açık uçlu;"].join("\r\n");
const set = {
  locked_at: null,
  inventory_set_questions: [{ position: 1, section: "Teknik", body: "Testi önceden düşünürüm.", question_type: "open_ended", allow_multiple: false, is_scored: false, options: [] }],
};

function deps(overrides: Partial<Omit<SaveInventoryImportDeps, "saveSet" | "insertImport" | "insertImportRows" | "setImportStatus">> = {}) {
  return {
    authorize: async () => ({ ok: true as const, userId: "u1" }),
    downloadFile: async () => new TextEncoder().encode(file),
    getSet: async () => set,
    logError: vi.fn(),
    ...overrides,
    insertImport: vi.fn<SaveInventoryImportDeps["insertImport"]>(async () => {}),
    saveSet: vi.fn<SaveInventoryImportDeps["saveSet"]>(async () => {}),
    insertImportRows: vi.fn<SaveInventoryImportDeps["insertImportRows"]>(async () => {}),
    setImportStatus: vi.fn<SaveInventoryImportDeps["setImportStatus"]>(async () => {}),
  };
}

describe("saveInventoryQuestionImport", () => {
  it("records the import and saves the set with the new questions at the end", async () => {
    const d = deps();
    expect(await saveInventoryQuestionImport(input, d)).toEqual({ ok: true, data: { added: 2, failedRows: 1, skippedRows: 0 } });
    expect(d.insertImport.mock.calls[0][0]).toMatchObject({ id: IMPORT_ID, kind: "questions", source: null, period_id: null, row_count: 3 });
    expect(d.saveSet.mock.calls[0][1].map((q) => q.body)).toEqual(["Testi önceden düşünürüm.", "Fikrimi açıkça söylerim.", "Beklentin nedir?"]);
    expect(d.insertImportRows.mock.calls[0][0].map((row) => row.row_number)).toEqual([4]);
    expect(d.setImportStatus).toHaveBeenCalledWith(IMPORT_ID, "done");
  });

  it("refuses a locked set before reading the file", async () => {
    const d = deps({ getSet: async () => ({ ...set, locked_at: "2026-11-16T06:00:00Z" }) });
    expect(await saveInventoryQuestionImport(input, d)).toEqual({ ok: false, message: QUESTION_SET_MESSAGES.locked });
    expect(d.insertImport).not.toHaveBeenCalled();
  });

  it("explains a file that was already saved", async () => {
    const d = deps();
    d.insertImport.mockRejectedValueOnce(Object.assign(new Error("duplicate key imports_same_file_once"), { code: "23505" }));
    expect(await saveInventoryQuestionImport(input, d)).toEqual({ ok: false, message: INVENTORY_SAVE_MESSAGES.sameFile });
    expect(d.saveSet).not.toHaveBeenCalled();
  });

  it("marks the import failed and shows the database message when the set cannot be saved", async () => {
    const d = deps();
    d.saveSet.mockRejectedValueOnce(Object.assign(new Error("Soru seti kilitli."), { code: "P0001" }));
    expect(await saveInventoryQuestionImport(input, d)).toEqual({ ok: false, message: "Soru seti kilitli." });
    expect(d.setImportStatus).toHaveBeenCalledWith(IMPORT_ID, "failed");
  });

  it("stops when the file is gone or adds nothing", async () => {
    expect(await saveInventoryQuestionImport(input, deps({ downloadFile: async () => null }))).toEqual({
      ok: false,
      message: INVENTORY_SAVE_MESSAGES.fileNotFound,
    });
    const empty = deps({ downloadFile: async () => new TextEncoder().encode("Bölüm;Soru metni;Cevap türü;Seçenekler\r\nGenel;;Açık uçlu;") });
    expect(await saveInventoryQuestionImport(input, empty)).toEqual({ ok: false, message: INVENTORY_SAVE_MESSAGES.nothingToAdd });
  });
});

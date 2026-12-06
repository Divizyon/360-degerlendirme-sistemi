import { describe, expect, it, vi } from "vitest";

import { type PreviewDeps, previewInventoryUpload } from "./preview";

// Örnek veri; gerçek kişi değildir.
const context = {
  participants: [{ id: "p-ayse", email: "ayse@example.com" }],
  items: [{ code: "M1", competencyId: "c-a", scored: true }],
  existingParticipantIds: [],
};

function deps(overrides: Partial<PreviewDeps> = {}): PreviewDeps {
  return {
    authorize: async () => ({ ok: true }),
    loadContext: async () => context,
    logError: vi.fn(),
    ...overrides,
  };
}

function form(lines: string[] | null, mode: string | null = "skip") {
  const data = new FormData();
  if (lines !== null) {
    data.set("file", new File([lines.join("\r\n")], "envanter.csv", { type: "text/csv" }));
  }
  if (mode !== null) data.set("mode", mode);
  return data;
}

describe("previewInventoryUpload", () => {
  it("checks the role before anything else", async () => {
    const loadContext = vi.fn();
    const result = await previewInventoryUpload(
      form(["E-posta;M1"]),
      deps({ authorize: async () => ({ ok: false, message: "Yetkiniz yok." }), loadContext }),
    );

    expect(result).toEqual({ status: "error", message: "Yetkiniz yok.", issueList: null });
    expect(loadContext).not.toHaveBeenCalled();
  });

  it("asks for a file and a duplicate choice", async () => {
    const noFile = await previewInventoryUpload(form(null), deps());
    expect(noFile).toMatchObject({ status: "error", message: "Yüklenecek CSV ya da XLSX dosyasını seçin." });

    const noMode = await previewInventoryUpload(form(["E-posta;M1"], null), deps());
    expect(noMode).toMatchObject({
      status: "error",
      message: "Mevcut kayıtlar için güncelle ya da atla seçeneğini seçin.",
    });
  });

  it("returns counts and the issue list", async () => {
    const result = await previewInventoryUpload(
      form(["E-posta;M1", "ayse@example.com;4", "yok@example.com;3"]),
      deps(),
    );

    expect(result).toMatchObject({
      status: "done",
      summary: { totalRows: 2, created: 1, updated: 0, skipped: 0, failed: 1 },
      issueList: {
        totalCount: 1,
        rows: [expect.objectContaining({ rowNumber: 3, column: "E-posta", severity: "error" })],
      },
    });
    if (result.status !== "done") return;
    expect(result.issueList.csv).toContain("yok@example.com");
  });

  it("lists an empty unscored item without failing the row", async () => {
    const result = await previewInventoryUpload(
      form(["E-posta;M1;M2", "ayse@example.com;4;"]),
      deps({
        loadContext: async () => ({
          ...context,
          items: [...context.items, { code: "M2", competencyId: "c-a", scored: false }],
        }),
      }),
    );

    expect(result).toMatchObject({
      status: "done",
      summary: { created: 1, failed: 0 },
      issueList: { rows: [expect.objectContaining({ rowNumber: 2, column: "M2", severity: "info" })] },
    });
  });

  it("explains when there are no inventory items yet", async () => {
    const result = await previewInventoryUpload(
      form(["E-posta;M1"]),
      deps({ loadContext: async () => ({ ...context, items: [] }) }),
    );
    expect(result).toMatchObject({ status: "error", message: expect.stringContaining("maddeleri bulunamadı") });
  });

  it("hides unexpected errors behind a generic message", async () => {
    const logError = vi.fn();
    const result = await previewInventoryUpload(
      form(["E-posta;M1"]),
      deps({
        loadContext: async () => {
          throw new Error("connection refused");
        },
        logError,
      }),
    );

    expect(result).toMatchObject({ status: "error", message: expect.stringContaining("beklenmeyen") });
    expect(logError).toHaveBeenCalledOnce();
  });
});

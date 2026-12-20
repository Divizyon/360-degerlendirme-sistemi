import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./actions", () => ({ createPeriodAction: vi.fn() }));

import { buildInventoryCreateData, type InventoryCreateState } from "./inventory-create";
import { InventoryCreateScreen } from "./inventory-create-view";

// Text between tags (collected, not stripped: no sanitizer-like replace; CodeQL
// js/incomplete-multi-character-sanitization). Same result for markup that starts and ends with a tag.
function textOf(markup: string): string {
  return Array.from(markup.matchAll(/>([^<]*)</g), (match) => match[1]).join("");
}

const NOW = new Date("2026-12-20T10:00:00+03:00");

function data(sources: string[] = []) {
  return buildInventoryCreateData({
    iteration: { id: 8, name: "Güz 2026 Dönemi" },
    sprintRows: [{ id: 11, name: "Marketplace", startsOn: "2026-12-21", endsOn: "2027-01-01" }],
    squadRows: [{ id: 1, name: "Divizyon Günlüğü" }],
    memberRows: [
      { squadId: 1, userId: "a" },
      { squadId: 1, userId: "b" },
    ],
    userRows: [
      { id: "a", name: "Ayşe", surname: "Kaya" },
      { id: "b", name: "Bora", surname: "Işık" },
    ],
    sources,
  });
}

function render(props: { sources?: string[]; questionCount?: number; state?: Partial<InventoryCreateState> } = {}) {
  const d = data(props.sources);
  const base: InventoryCreateState = {
    stepIndex: 0,
    selectedIds: ["a", "b"],
    source: "baseline_inventory",
    startsOn: "2027-01-01",
    endsOn: "2027-01-04",
  };
  return renderToStaticMarkup(
    <InventoryCreateScreen
      data={d}
      questionCount={props.questionCount ?? 53}
      questionsSlot={<p>SORU LİSTESİ</p>}
      editQuestionsHref="/envanter-sorulari?iterasyon=8"
      initialState={{ ...base, ...props.state }}
      now={NOW}
    />,
  );
}

const buttons = (html: string) => html.match(/<button[^>]*data-slot="button"[^>]*>[\s\S]*?<\/button>/g) ?? [];

describe("InventoryCreateScreen", () => {
  it("step 1 shows the header, step bar, questions and İleri", () => {
    const html = render();
    expect(html).toMatch(/<a [^>]*href="\/donemler\?donem=8"[^>]*>.*Güz 2026 Dönemi<\/a>/);
    expect(html).toMatch(/<h1[^>]*>Envanter testi oluştur<\/h1>/);
    expect(html).toMatch(/<ol aria-label="Adımlar"/);
    expect(html).toMatch(/aria-current="step"[^>]*>[\s\S]*?Sorular/);
    expect(html).toContain("SORU LİSTESİ");
    expect(html).toContain('href="/envanter-sorulari?iterasyon=8"');
    expect(html).toContain("Soruları düzenle");
    const [next] = buttons(html);
    expect(next).toContain("İleri");
    expect(next).not.toMatch(/ disabled=""/);
  });

  it("step 1 turns İleri off without questions", () => {
    const html = render({ questionCount: 0 });
    expect(buttons(html)[0]).toMatch(/ disabled=""/);
    expect(html).toContain("Önce envanter soruları tanımlanmalı.");
  });

  it("step 2 lists squads with checkboxes, the count and the kind segment", () => {
    const html = render({ sources: ["end_inventory"], state: { stepIndex: 1 } });
    expect(html).toContain("2 / 2 katılımcı");
    expect(html).toContain("Tümünü kaldır");
    expect(html).toMatch(/<legend[^>]*>Envanter türü<\/legend>/);
    expect(html).toMatch(/<legend[^>]*>Divizyon Günlüğü/);
    expect(html.match(/type="checkbox"/g)).toHaveLength(2);
    // The end inventory exists already: its radio is off and says so.
    const endRadio = html.match(/<input[^>]*value="end_inventory"[^>]*>/)?.[0] ?? "";
    expect(endRadio).toContain('disabled=""');
    expect(html.match(/<input[^>]*value="baseline_inventory"[^>]*>/)?.[0]).not.toContain('disabled=""');
    expect(html).toContain("zaten var");
    const labels = buttons(html).map((button) => textOf(button).trim());
    expect(labels).toEqual(["Tümünü kaldır", "Geri", "İleri"]);
  });

  it("step 3 shows the summary rows, dates and the two save buttons", () => {
    const html = render({ state: { stepIndex: 2 } });
    for (const text of [
      "Tür",
      "Başlangıç envanteri",
      "53 soru",
      "2 kişi",
      "2 atama (her katılımcı kendini)",
      "106 yanıt (2 × 53)",
      "Divizyon Günlüğü: 2 kişi",
      "1 Oca – 4 Oca",
      "Kayıt: 1 taslak envanter dönemi",
      "Kişi seçimi kaydedilmez",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).toMatch(/<legend[^>]*>Süre<\/legend>/);
    const [, save, send] = buttons(html);
    expect(save).toContain("Taslak kaydet");
    expect(save).not.toMatch(/ disabled=""/);
    expect(send).toContain("Formu gönder");
    expect(send).toMatch(/ disabled=""/);
  });

  it("step 3 keeps saving off when both kinds already exist", () => {
    const html = render({ sources: ["baseline_inventory", "end_inventory"], state: { stepIndex: 2, source: null } });
    expect(html).toContain("Bu dönemde başlangıç ve bitiş envanteri zaten var.");
    expect(html).toContain("Başlangıç ve bitiş envanteri zaten var</dd>");
    expect(html).not.toContain("Seçilmedi");
    expect(buttons(html)[1]).toMatch(/ disabled=""/);
  });
});

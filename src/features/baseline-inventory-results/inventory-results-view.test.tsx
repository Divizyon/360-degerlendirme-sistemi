import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { InventoryResultsPage, InventoryResultView } from "./inventory-results";
import { averageSectionScore, InventoryResultsView } from "./inventory-results-view";
import { filterPeople, personInitials } from "./participant-picker";

const result: InventoryResultView = {
  kind: "baseline",
  sourceLabel: "Başlangıç envanteri",
  sentAt: "05.12.2026 14:00",
  sections: [
    { name: "Öz yönetim", score: 3.5, reason: null },
    { name: "Teknik", score: null, reason: "Bölümdeki 1 puanlı sorunun hiçbiri cevaplanmamış. Puan oluşmadı; bu 0 demek değildir." },
  ],
  unscoredSections: ["Tercihler"],
  answeredCount: 2,
  questionCount: 3,
  pairedScores: false,
  answers: [
    { questionId: "q1", section: "Öz yönetim", body: "Plan yaparım.", answer: "Bazen", score: 3, status: "scored" },
    { questionId: "q2", section: "Teknik", body: "Test yazarım.", answer: null, score: null, status: "missing" },
    { questionId: "q3", section: "Tercihler", body: "Alanın?", answer: "Frontend", score: null, status: "unscoredSection" },
  ],
};

/** Visible text of the markup, with tags and React's text separators removed. */
function textOf(html: string): string {
  return html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

function page(tab: InventoryResultsPage["query"]["tab"]): InventoryResultsPage {
  return {
    emptyMessage: null,
    query: { iterationId: 2, squadId: 89, participantId: "11111111-1111-4111-8111-111111111111", tab },
    iterations: [{ value: 2, label: "T-3.5" }],
    squads: [{ value: 89, label: "Mobil" }],
    participants: [{ value: "11111111-1111-4111-8111-111111111111", label: "Ada Yıldız", completed: true }],
    result: { ok: true, data: result },
  };
}

describe("InventoryResultsView", () => {
  it("shows section scores, source and date, and never a missing score as 0 (AC3, AC4, AC7)", () => {
    const html = renderToStaticMarkup(<InventoryResultsView page={page("baseline")} />);
    const text = textOf(html);
    // Summary card: who, source and date (AC3), counts.
    expect(text).toContain("Ada Yıldız");
    expect(text).toContain("Mobil · T-3.5");
    expect(text).toContain("Kaynak Başlangıç envanteri");
    expect(text).toContain("Gönderim 05.12.2026 14:00");
    expect(text).toContain("Puanlanan bölüm 1 / 3");
    expect(text).toContain("1 bölüm puanlanmaz · 1 bölüm puanlanamadı");
    expect(text).toContain("Cevaplanan soru 2 / 3");
    expect(text).toContain("%67");
    expect(text).toContain("Eksik cevap 1");
    // Bars and the unscored section.
    expect(text).toContain("3,5");
    expect(text).toContain("Puanlanamadı.");
    expect(text).toContain("Tercihler");
    expect(text).toContain("Envanter puanı genel sprint puanına katılmaz.");
    expect(html).not.toContain(">0,0<");
    expect(html).toMatch(/aria-current="page"[^>]*>Başlangıç</);
    // Filter is a ghost button and the page has the participant as h2.
    expect(html).toMatch(/<h2[^>]*>Ada Yıldız<\/h2>/);
  });

  it("says when the scores use only the questions answered in both inventories", () => {
    const paired = { ...page("baseline"), result: { ok: true as const, data: { ...result, pairedScores: true } } };
    expect(renderToStaticMarkup(<InventoryResultsView page={paired} />)).toContain(
      "iki envanterde de cevaplanan sorulardan hesaplandı",
    );
    expect(renderToStaticMarkup(<InventoryResultsView page={page("baseline")} />)).not.toContain("iki envanterde");
  });

  it("lists raw answers with status and filters them", () => {
    const all = renderToStaticMarkup(<InventoryResultsView page={page("answers")} />);
    const text = textOf(all);
    expect(text).toContain("1 puanlandı");
    expect(text).toContain("1 puanlanmaz");
    expect(text).toContain("1 eksik");
    // Narrow screens get a second table with the question as the sticky row header.
    expect(all).toMatch(/<th scope="row"[^>]*sticky[^>]*>Plan yaparım\.<\/th>/);
    expect(all).toContain("Eksik cevap");
    expect(all).toContain("Puanlanmayan bölüm");

    const missing = renderToStaticMarkup(
      <InventoryResultsView page={page("answers")} answerFilter={{ section: null, status: "missing" }} />,
    );
    expect(missing).toContain("Test yazarım.");
    expect(missing).not.toContain("Plan yaparım.");
  });

  it("shows why there is no result and the empty state", () => {
    const noResult = renderToStaticMarkup(
      <InventoryResultsView page={{ ...page("end"), result: { ok: false, message: "Bitiş envanteri yok." } }} />,
    );
    expect(noResult).toContain("Bitiş envanteri yok.");

    const empty = renderToStaticMarkup(
      <InventoryResultsView page={{ ...page("baseline"), emptyMessage: "Henüz dönem yok." }} />,
    );
    expect(empty).toContain("Henüz envanter sonucu yok");
    expect(empty).not.toContain("İterasyon");
  });
});

describe("prototype parts (ui4)", () => {
  it("shows the empty state and person cards with badges when nobody is chosen", () => {
    const base = page("baseline");
    const html = renderToStaticMarkup(
      <InventoryResultsView
        page={{
          ...base,
          query: { ...base.query, participantId: null },
          participants: [
            { value: "a", label: "Ada Yıldız", completed: true },
            { value: "c", label: "Can Demir", completed: false },
          ],
          result: null,
        }}
      />,
    );
    const text = textOf(html);
    expect(text).toContain("Bir katılımcı seçerek başla");
    expect(text).toContain("✓ Envanter");
    expect(text).toContain("Bekliyor");
    expect(html).toContain("katilimci=c");
  });

  it("shows the baseline score, a dash for the last 360 and the start → now card", () => {
    const text = textOf(renderToStaticMarkup(<InventoryResultsView page={page("baseline")} />));
    expect(text).toContain("Başlangıç puanı 3,5");
    expect(text).toContain("Son 360 puanı —");
    expect(text).toContain("Başlangıç → şimdi");
    expect(text).toContain("3,5 → —");
    expect(text).toContain("Radar için en az 3 puanlı bölüm gerekir.");
  });

  it("averages scored sections and finds people by name", () => {
    expect(averageSectionScore([{ score: 3 }, { score: null }, { score: 4 }])).toBe(3.5);
    expect(averageSectionScore([{ score: null }])).toBeNull();
    expect(personInitials("ada yıldız")).toBe("AY");
    expect(filterPeople([{ name: "Çağla Işık" }, { name: "Ali" }], "çağ")).toEqual([{ name: "Çağla Işık" }]);
  });

  it("renders an active PDF print button for the selected participant", () => {
    const html = renderToStaticMarkup(<InventoryResultsView page={page("baseline")} />);

    expect(html).toContain("data-print-hidden");
    expect(html).toContain("PDF");
    expect(html).not.toContain('title="Yakında"');
  });
});

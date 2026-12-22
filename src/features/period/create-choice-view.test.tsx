import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CreateChoiceView, WizardBackLink } from "./create-choice-view";

describe("CreateChoiceView", () => {
  it("shows the back link, heading, iteration name and three link cards", () => {
    const html = renderToStaticMarkup(<CreateChoiceView iteration={{ id: 8, name: "Güz 2026 Dönemi" }} />);

    expect(html).toMatch(/<a [^>]*href="\/donemler\?donem=8"[^>]*>.*Güz 2026 Dönemi<\/a>/);
    expect(html).toMatch(/<h1[^>]*>Değerlendirme oluştur<\/h1>/);
    expect(html).toMatch(/<p[^>]*>Güz 2026 Dönemi<\/p>/);

    expect(html).toContain('class="grid gap-5 md:grid-cols-3"');
    expect(html.match(/data-slot="create-choice-card"/g)).toHaveLength(3);
    const cards = html.match(/<a [^>]*data-slot="create-choice-card"[^>]*>/g) ?? [];
    expect(cards).toHaveLength(3);
    expect(cards[0]).toContain('href="/donemler/yeni?tur=sprint"');
    expect(cards[1]).toContain('href="/donemler/yeni?tur=bagimsiz"');
    expect(html).toContain("Sprint değerlendirmesi");
    expect(html).toContain("Atamalar ekipten gelir.");
    expect(html).toContain("Sprintten bağımsız değerlendirme");
    expect(html).toContain("Seçtiğin formu dönem içinde istediğin kişilere gönderir.");
    // 042 EK 7: "Envanter testi" is the third link card.
    expect(cards[2]).toContain('href="/donemler/yeni?tur=envanter"');
    expect(html).toContain("Envanter testi");
    expect(html).toContain("Başlangıç ya da bitiş envanterini program geneline gönderir. Yetkinliklere genel bakış.");
    expect(html).toContain("lucide-clipboard-list");
    // No card is disabled (the attribute; button classes may name the aria-disabled: variant).
    expect(html).not.toMatch(/ aria-disabled="/);
    // Card icons are decorative: the title says what the card is.
    expect(html.match(/aria-hidden="true"/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it("links to the drafts page from the top right (Efe, 21 Ara)", () => {
    const html = renderToStaticMarkup(<CreateChoiceView iteration={{ id: 8, name: "Güz 2026 Dönemi" }} />);
    expect(html).toMatch(/<a [^>]*href="\/donemler\/yeni\/taslaklar"[^>]*>.*Taslak değerlendirmeler<\/a>/);
    // In the page header's action area, after the title, not among the three choice cards.
    expect(html.indexOf("Taslak değerlendirmeler")).toBeGreaterThan(html.indexOf("Değerlendirme oluştur</h1>"));
    expect(html.match(/data-slot="create-choice-card"/g)).toHaveLength(3);
  });

  it("falls back to the period list without an iteration", () => {
    const html = renderToStaticMarkup(<CreateChoiceView iteration={null} />);
    expect(html).toMatch(/<a [^>]*href="\/donemler"[^>]*>.*Değerlendirme dönemleri<\/a>/);
    expect(html).not.toMatch(/<p[ >]/);
  });
});

describe("WizardBackLink", () => {
  it("links back to the choice screen", () => {
    const html = renderToStaticMarkup(<WizardBackLink />);
    expect(html).toMatch(/<a [^>]*href="\/donemler\/yeni"[^>]*>.*Değerlendirme oluştur<\/a>/);
  });
});

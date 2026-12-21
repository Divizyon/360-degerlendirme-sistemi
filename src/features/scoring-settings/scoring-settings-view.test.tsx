import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ScoringSettingsBackLink } from "./scoring-settings-back-link";
import { ScoringSettingsView } from "./scoring-settings-view";

describe("ScoringSettingsView", () => {
  it("renders exactly 3 cards linking to the sibling scoring pages", () => {
    const html = renderToStaticMarkup(
      <ScoringSettingsView period={{ id: "p-1", title: "Sprint 3 · Çınar" }} />,
    );

    expect(html).toContain("Sprint 3 · Çınar · Puanlama ayarları");
    expect(html).toContain('href="/donemler"');
    expect(html).toContain("Dönemlere dön");

    expect(html).toContain("Tür ağırlığı");
    expect(html).toContain('href="/donemler/p-1/agirliklar"');
    expect(html).toContain("Soru ağırlıkları");
    expect(html).toContain('href="/donemler/p-1/puanlama"');
    expect(html).toContain("Seviye tanımları");
    expect(html).toContain('href="/donemler/p-1/seviyeler"');

    expect(html.match(/data-slot="card"/g)).toHaveLength(3);
    expect(html).not.toContain("Yetkinlik ağırlığı");
  });

  it("uses the fallback period title when title is null", () => {
    const html = renderToStaticMarkup(<ScoringSettingsView period={{ id: "p-1", title: null }} />);

    expect(html).toContain("Değerlendirme dönemi · Puanlama ayarları");
  });
});

describe("ScoringSettingsBackLink", () => {
  it("links back to the period scoring settings page", () => {
    const html = renderToStaticMarkup(<ScoringSettingsBackLink periodId="p-1" />);

    expect(html).toContain("← Puanlama ayarları");
    expect(html).toContain('href="/donemler/p-1/puanlama-ayarlari"');
  });
});

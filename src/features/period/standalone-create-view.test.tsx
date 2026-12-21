import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./actions", () => ({ createPeriodAction: vi.fn() }));

import { buildStandaloneCreateData, INITIAL_STANDALONE_STATE, INVENTORY_FORM_ID } from "./standalone-create";
import { StandaloneCreateView } from "./standalone-create-view";

const DATA = buildStandaloneCreateData({
  iteration: { id: 8, name: "Güz 2026 Dönemi" },
  sprintRows: [{ id: 9, name: "Divizyon Günlüğü", startsOn: "2026-11-23", endsOn: "2026-12-04" }],
  sprintSquadIds: { 9: [1] },
  squadRows: [{ id: 1, name: "Divizyon Günlüğü" }],
  memberRows: [
    { squadId: 1, userId: "a" },
    { squadId: 1, userId: "b" },
  ],
  mentorIds: ["m1"],
  userRows: [
    { id: "a", name: "Ayşe", surname: "Kaya" },
    { id: "b", name: "Bora", surname: "Işık" },
    { id: "m1", name: "Mehmet", surname: "Mentor" },
  ],
  inventoryCount: 53,
  typeCounts: { progress_survey: 6 },
});

describe("StandaloneCreateView", () => {
  it("shows the back link, heading, four cards and the summary", () => {
    const html = renderToStaticMarkup(<StandaloneCreateView data={DATA} />);

    expect(html).toMatch(/<a [^>]*href="\/donemler\?donem=8"[^>]*>.*Güz 2026 Dönemi<\/a>/);
    expect(html).toMatch(/<h1[^>]*>Sprintten bağımsız değerlendirme<\/h1>/);
    for (const title of ["Form", "Dolduracak kişiler", "Değerlendirme konusu", "Ad ve süre", "Özet"]) {
      expect(html).toMatch(new RegExp(`<h2[^>]*>${title}</h2>`));
    }
    expect(html).toContain('href="/soru-havuzu/yeni"');
    expect(html).toContain("Yeni form hazırla");
    // Radio groups are named by their card heading.
    expect(html.match(/role="radiogroup"/g)).toHaveLength(2);
    expect(html).toContain("Dönemin envanter soru seti · 53 soru");
    expect(html).toContain("Sprint ilerlemesini sorar · 6 soru");
    expect(html).toContain("soru yok");
    // Segmented control with the five audience modes, "Bütün katılımcılar" pressed.
    for (const label of ["Bütün katılımcılar", "Sprint seç", "Squad seç", "Kişi seç", "Mentorlar"]) {
      expect(html).toContain(label);
    }
    expect(html).toMatch(/aria-pressed="true"[^>]*>Bütün katılımcılar/);
    expect(html).toContain("Herkes aynı squad&#x27;dan en fazla 4 kişiyi değerlendirir");
    expect(html).toContain("2 kişi");
    expect(html).toContain("Yalnız program ekibi");
  });

  it("disables both buttons and lists what is missing on an empty form", () => {
    const html = renderToStaticMarkup(<StandaloneCreateView data={DATA} />);
    const buttons = html.match(/<button[^>]*data-slot="button"[^>]*>/g) ?? [];
    expect(buttons).toHaveLength(2);
    for (const button of buttons) expect(button).toMatch(/ disabled=""/);
    expect(html).toContain("Eksikler");
    expect(html).toContain("Form seçin.");
    expect(html).toContain("Açılış tarihini seçin.");
  });

  it("enables only 'Taslak kaydet' for Ana Envanter + Kendisi for one squad", () => {
    const html = renderToStaticMarkup(
      <StandaloneCreateView
        data={DATA}
        initialState={{
          ...INITIAL_STANDALONE_STATE,
          formId: INVENTORY_FORM_ID,
          audienceMode: "squad",
          squadIds: [1],
          subject: "self",
          name: "Ana Envanter · Güz 2026",
          startsOn: "2026-11-24",
          endsOn: "2026-11-26",
        }}
      />,
    );
    const buttons = html.match(/<button[^>]*data-slot="button"[^>]*>/g) ?? [];
    expect(buttons[0]).toMatch(/ disabled=""/);
    expect(buttons[1]).not.toMatch(/ disabled=""/);
    expect(html).not.toContain("Eksikler");
    expect(html).toContain("dönem sayfasından başlatılır");
    expect(html).toContain("24 Kas – 26 Kas");
    expect(html).toMatch(/data-checked="true"[^>]*>.*Ana Envanter/);
  });

  it("explains a preview-only combination", () => {
    const html = renderToStaticMarkup(
      <StandaloneCreateView
        data={DATA}
        initialState={{
          ...INITIAL_STANDALONE_STATE,
          formId: "progress_survey",
          subject: "program",
          name: "İlerleme anketi · Güz 2026",
          startsOn: "2026-12-23",
          endsOn: "2026-12-25",
        }}
      />,
    );
    const buttons = html.match(/<button[^>]*data-slot="button"[^>]*>/g) ?? [];
    for (const button of buttons) {
      expect(button).toMatch(/ disabled=""/);
      expect(button).toContain('title="Yalnız önizleme"');
    }
    expect(html).toContain("Bu form türü için kayıt sonraki sürümde.");
  });
});

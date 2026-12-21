import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { PeriodCreateWizard } from "./period-create-wizard";
import type { WizardStepId } from "./period-create-wizard-steps";
import { PERIOD_SOURCE_HINTS } from "./period-form-result";

// The Server Action is not called while rendering.
vi.mock("./actions", () => ({ createPeriodAction: vi.fn() }));

const sprints = [
  { id: "7", name: "Sprint 7", endsOn: "2026-12-25" },
  { id: "8", name: "Sprint 8", endsOn: null },
];
const teams = [
  { id: "3", name: "Ekip Kuzey", memberCount: 6 },
  { id: "4", name: "Ekip Güney", memberCount: 2 },
];

function render(initialStep?: WizardStepId) {
  return renderToStaticMarkup(
    <PeriodCreateWizard sprints={sprints} teams={teams} initialStep={initialStep} />,
  );
}

describe("PeriodCreateWizard", () => {
  it("starts on the sprint step with the step indicator and only an İleri button", () => {
    const html = render();
    expect(html).toContain("Değerlendirme oluştur");
    expect(html).toContain('aria-label="Adımlar"');
    for (const label of ["Sprint", "Türler", "Atamalar", "Formlar", "Takvim", "Kontrol"]) {
      expect(html).toContain(label);
    }
    // Exactly one current step, the first.
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-current="step"[^>]*>1</);
    expect(html).toContain("Adım 1 / 6: Sprint");
    expect(html).toContain('id="source"');
    expect(html).toContain('id="sprintId"');
    expect(html).toContain('id="teamId"');
    expect(html).toContain("Sprint 7");
    expect(html).toContain("Ekip Kuzey");
    expect(html).toContain("İleri");
    expect(html).not.toContain(">Geri<");
    expect(html).not.toContain("Taslak olarak oluştur");
    // Fields of later steps are not on the page yet.
    expect(html).not.toContain('id="startsAt"');
  });

  it("lets the user choose the relation groups on the types step", () => {
    const html = render("types");
    expect(html).toContain("Adım 2 / 6: Türler");
    expect(html).toContain("<legend");
    expect(html.match(/type="checkbox"/g)).toHaveLength(4);
    expect(html).toContain("Öz");
    expect(html).toContain("Mentor ↔ Üye");
    expect(html).toContain("Mentor → Üye, Üye → Mentor");
    expect(html).toContain("Program ekibi ↔ Üye");
    expect(html).toContain(">Geri<");
  });

  it("shows the peer count and the assignment info on the assignments step", () => {
    const html = render("assignments");
    expect(html).toContain('id="peerCount"');
    expect(html).toContain(
      "Atamalar ekip üyeliğinden oluşur; kişi bazında değişikliği taslakta yaparsın.",
    );
  });

  it("explains on the forms step where questions are added", () => {
    const html = render("forms");
    expect(html).toContain(
      "Sorular dönem oluşturulduktan sonra dönemin Sorular sayfasında eklenir.",
    );
  });

  it("asks for Turkey-time dates on the schedule step", () => {
    const html = render("schedule");
    expect(html).toContain("Başlangıç (Türkiye saati)");
    expect(html).toContain("Bitiş (Türkiye saati)");
    expect(html).toContain('type="datetime-local"');
    expect(html).toContain("Dönem adı seçilen sprint ve ekipten oluşur.");
  });

  it("shows the summary table and the create button on the review step", () => {
    const html = render("review");
    expect(html).toContain("Adım 6 / 6: Kontrol");
    expect(html).toContain("<table");
    for (const label of ["Kaynak", "Sprint", "Ekip", "Türler", "Akran sayısı", "Tarih aralığı"]) {
      expect(html).toContain(`>${label}</th>`);
    }
    expect(html).toContain("Sistem dönemi");
    expect(html).toContain("Taslak olarak oluştur");
    expect(html).toContain('type="submit"');
    expect(html).not.toContain("İleri");
  });

  it("preselects the inventory source from ?kaynak=bagimsiz, and the system source without it (026 EK 4)", () => {
    const standalone = renderToStaticMarkup(
      <PeriodCreateWizard sprints={sprints} teams={teams} initialSource="baseline_inventory" />,
    );
    // The select gets its value from the form state when it mounts; the hint
    // below it already follows the preselected source while rendering.
    expect(standalone).toContain(PERIOD_SOURCE_HINTS.baseline_inventory);
    expect(standalone).not.toContain(PERIOD_SOURCE_HINTS.system);

    expect(render()).toContain(PERIOD_SOURCE_HINTS.system);
  });
});

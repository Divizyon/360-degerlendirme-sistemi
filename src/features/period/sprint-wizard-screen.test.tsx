import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { EVALUATION_TYPES } from "./evaluation-types";
import type { WizardSprint } from "./sprint-wizard";
import { buildSprintWizardFormOptions, defaultSprintWizardFormOptions } from "./sprint-wizard-forms";
import { SprintWizardScreen } from "./sprint-wizard-screen";

// Every type has bank questions, so the Kontrol step has no question blocker (K-7).
const ALL_BANK_OPTIONS = buildSprintWizardFormOptions({
  bankQuestions: EVALUATION_TYPES.map((type) => ({ raterTypes: [...type.raterTypes] })),
});

// Server Actions are not called while rendering.
vi.mock("./actions", () => ({
  createPeriodAction: vi.fn(),
  generatePeriodAssignmentsAction: vi.fn(),
  startPeriodAction: vi.fn(),
}));

function sprint(id: number, name: string, status: WizardSprint["status"], existing: string | null = null): WizardSprint {
  return {
    id,
    name,
    code: `SPR-0${id - 8}`,
    displayName: `Sprint ${id - 8} · ${name}`,
    startsOn: "2026-12-14",
    endsOn: "2026-12-25",
    status,
    squads: [
      { teamId: 1, teamName: "Divizyon Günlüğü", participantCount: 13, leadCount: 2, mentorNames: ["Demo Hesap"], ...(existing ? { existingCount: 1, openCount: 0, nextRound: 2 } : { existingCount: 0, openCount: 0, nextRound: 1 }) },
    ],
  };
}

const SPRINTS = [
  sprint(9, "Divizyon Günlüğü", "closed", "p9"),
  sprint(10, "360° Değerlendirme", "published", "p10"),
  sprint(11, "Marketplace", "active", "p11"),
  sprint(12, "Program İzleme", "none"),
];
const ITERATION = { id: 8, name: "Güz 2026 Dönemi" };

function render(props: Partial<Parameters<typeof SprintWizardScreen>[0]> = {}) {
  return renderToStaticMarkup(
    <SprintWizardScreen iteration={ITERATION} sprints={SPRINTS} formOptions={ALL_BANK_OPTIONS} {...props} />,
  );
}

describe("SprintWizardScreen", () => {
  it("shows the back link, heading, iteration and the six-part step bar", () => {
    const html = render();
    expect(html).toMatch(/<a [^>]*href="\/donemler\/yeni"[^>]*>.*Değerlendirme oluştur<\/a>/);
    expect(html).toMatch(/<h1[^>]*>Sprint değerlendirmesi oluştur<\/h1>/);
    expect(html).toContain("Güz 2026 Dönemi");
    const steps = html.match(/<ol aria-label="Adımlar".*?<\/ol>/)?.[0] ?? "";
    expect(steps.match(/<li /g)).toHaveLength(6);
    for (const label of ["Sprint", "Türler", "Atamalar", "Formlar", "Takvim", "Kontrol"]) expect(steps).toContain(label);
    expect(steps).toMatch(/<li aria-current="step"[^>]*>.*?Sprint</);
  });

  it("step 1: one selectable card per sprint, name and participant count (user, 20 Ara); continue disabled without a choice", () => {
    const html = render();
    expect(html).toMatch(/<h2[^>]*>Sprintler<\/h2>/);
    expect(html.match(/data-slot="selectable-card"/g)).toHaveLength(4);
    expect(html.match(/type="checkbox"/g)).toHaveLength(4);
    for (const label of ["Sonuç paylaşılmadı", "Sonuç paylaşıldı", "Dolduruluyor", "Oluşturulmadı"]) expect(html).not.toContain(label);
    expect(html).not.toContain("SPR-03");
    expect(html).toContain("13 katılımcı");
    expect(html).toContain("0 değerlendirme oluşacak");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Devam et<\/button>/);
    expect(html).not.toContain(">Geri<");
  });

  it("step 1 with a selection: card checked, count shown, continue enabled", () => {
    const html = render({ initialSprintIds: [12] });
    expect(html.match(/data-checked=""/g)).toHaveLength(1);
    expect(html.match(/checked=""/g)?.length).toBeGreaterThanOrEqual(1);
    // All six types for 13 people: 13 + 13 + 52 + 44 + 26 + 26.
    expect(html).toContain("174 değerlendirme oluşacak");
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Devam et<\/button>/);
  });

  it("step 2: six type cards, all selected, with back", () => {
    const html = render({ initialStepIndex: 1, initialSprintIds: [12] });
    expect(html).toMatch(/<h2[^>]*>Değerlendirme türleri<\/h2>/);
    expect(html.match(/data-checked=""/g)).toHaveLength(6);
    for (const text of ["Katılımcı → sprint süreci", "Katılımcı → kendisi", "Katılımcı ↔ katılımcı", "Squad lead ↔ katılımcı", "Teknik liderlik ↔ katılımcı", "Mentor ↔ katılımcı"]) {
      expect(html).toContain(text);
    }
    expect(html).toContain(">Geri<");
  });

  it("step 6: summary, mentor warning, notes and both save buttons", () => {
    const html = render({ initialStepIndex: 5, initialSprintIds: [11, 12] });
    expect(html).toMatch(/<h2[^>]*>Özet<\/h2>/);
    for (const label of ["Dönem", "Sprintler", "Katılımcı", "Türler", "Toplam değerlendirme", "Süre"]) {
      expect(html).toContain(`<dt class="text-sm text-[var(--text-secondary)]">${label}</dt>`);
    }
    expect(html).toContain("Marketplace, Program İzleme");
    expect(html).toContain('data-slot="mentor-warning"');
    expect(html).toContain("İlerleme anketi, Lead, Teknik: yalnız önizleme");
    expect(html).toContain("Yeni değerlendirme olarak: 1");
    expect(html).toContain("Taslak kaydet");
    expect(html).toContain("Formları gönder");
    // Default dates of the selected sprints (sprint end → +3 days); saving is possible.
    expect(html).toContain("25 Ara – 28 Ara");
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>.*?Formları gönder<\/button>/);
  });

  it("step 6: a squad with an evaluation gets the next one (Efe, 21 Ara), saving stays possible", () => {
    const html = render({ initialStepIndex: 5, initialSprintIds: [11] });
    expect(html).toContain("Marketplace · Divizyon Günlüğü: 1 değerlendirme var, 2. değerlendirme oluşturulacak");
    expect(html).not.toContain("oluşturulacak yeni dönem yok");
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Taslak kaydet<\/button>/);
    // The earlier evaluation is closed in this fixture: no open-evaluation warning.
    expect(html).not.toContain('data-slot="open-evaluation-warning"');
  });

  it("step 6: warns when the squad's evaluation is still open", () => {
    const open: WizardSprint = {
      ...SPRINTS[2],
      squads: SPRINTS[2].squads.map((squad) => ({ ...squad, openCount: 1 })),
    };
    const html = render({ initialStepIndex: 5, initialSprintIds: [11], sprints: [open] });
    expect(html).toContain('data-slot="open-evaluation-warning"');
    expect(html).toContain("Yeni değerlendirme onunla aynı anda açık olacak.");
  });

  it("042 EK 9: the Sprintler heading has a select-all button that follows the selection", () => {
    const none = render();
    const button = none.match(/<button[^>]*data-slot="select-all-sprints"[^>]*>[^<]*<\/button>/)?.[0] ?? "";
    expect(button).toContain(">Tümünü seç<");
    expect(button).toContain('type="button"');
    expect(button).not.toContain("aria-pressed");
    expect(button).toContain("after:h-11");
    expect(render({ initialSprintIds: [9, 10] })).toContain(">Tümünü seç<");
    expect(render({ initialSprintIds: [9, 10, 11, 12] })).toContain(">Seçimi kaldır<");
    expect(render({ initialStepIndex: 1, initialSprintIds: [9] })).not.toContain("select-all-sprints");
  });
});

describe("SprintWizardScreen form preview (Efe, 21 Ara)", () => {
  it("the Formlar step previews in the wizard: no new tab and no link that leaves the wizard", () => {
    const formOptions = buildSprintWizardFormOptions({
      bankQuestions: [{ raterTypes: ["teammate"] }],
    });
    const html = render({ initialStepIndex: 3, initialSprintIds: [12], formOptions });
    expect(html).toMatch(/<h2[^>]*>Formlar<\/h2>/);
    expect(html).not.toContain("target=\"_blank\"");
    expect(html).not.toContain("/soru-havuzu");
    expect(html).toMatch(/<button type="button"[^>]*>.*?Önizle<span class="sr-only">: Soru havuzu · Akran<\/span>/);
  });
});

describe("SprintWizardScreen · types without bank questions (PR #209 review K-7)", () => {
  it("Kontrol names them and keeps both save buttons closed", () => {
    const html = render({ initialStepIndex: 5, initialSprintIds: [11], formOptions: defaultSprintWizardFormOptions() });
    expect(html).toContain("Soru havuzunda aktif sorusu olmayan tür:");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Taslak kaydet/);
  });
});

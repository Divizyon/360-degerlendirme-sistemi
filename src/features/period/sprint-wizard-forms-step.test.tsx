import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ANONYMITY_NOTICES } from "./anonymity-notice";
import { PREVIEW_NOT_SENT_LABEL } from "./evaluation-form";
import type { EvaluationOption, QuestionType } from "./evaluation-form-types";
import { buildSprintWizardFormOptions, type SprintWizardPreviewQuestion } from "./sprint-wizard-forms";
import {
  PREVIEW_EMPTY_LABEL,
  PREVIEW_LOADING_LABEL,
  PREVIEW_RATEE_NAME,
  PreviewForm,
  previewDeadline,
  previewInput,
  SprintWizardFormsStep,
  type SprintWizardFormsStepProps,
} from "./sprint-wizard-forms-step";

const PERIOD_ID = "0b6f3c2e-6d1a-4c1e-9a52-3f1d2b7c8e90";

const OPTIONS = buildSprintWizardFormOptions({
  iterations: [{ id: 8, name: "Güz 2026 Dönemi" }],
  periodQuestions: [
    { periodId: PERIOD_ID, iterationId: 8, periodCreatedAt: "2026-12-01", raterTypes: ["teammate", "self"] },
    { periodId: PERIOD_ID, iterationId: 8, periodCreatedAt: "2026-12-01", raterTypes: ["mentor"] },
    { periodId: PERIOD_ID, iterationId: 8, periodCreatedAt: "2026-12-01", raterTypes: ["member_to_mentor"] },
  ],
  bankQuestions: [{ raterTypes: ["teammate"] }],
});

const option = (id: string, label: string, position: number): EvaluationOption => ({
  id,
  label,
  position,
  score: null,
  next_question_id: null,
  ends_form: false,
});

const question = (
  id: string,
  body: string,
  raterTypes: string[],
  questionType: QuestionType = "scale",
  options: EvaluationOption[] = [],
): SprintWizardPreviewQuestion => ({
  id,
  body,
  position: 1,
  question_type: questionType,
  competencyName: "İletişim",
  options,
  raterTypes,
});

const QUESTIONS = [
  question("q1", "Toplantılara hazırlıklı gelir.", ["teammate", "self"]),
  question("q2", "Güçlü yönleri neler?", ["teammate"], "open_ended"),
  question("m1", "Mentor sorusu", ["mentor"]),
  question("m2", "Mentorun nasıl destek verdi?", ["member_to_mentor"], "multiple_choice", [
    option("o1", "Düzenli görüşme", 1),
    option("o2", "Kod incelemesi", 2),
  ]),
];

function props(overrides: Partial<SprintWizardFormsStepProps> = {}): SprintWizardFormsStepProps {
  return {
    types: ["teammate", "self", "technical"],
    options: OPTIONS,
    choices: {},
    onChange: () => {},
    previewKey: null,
    onPreviewChange: () => {},
    loadPreview: vi.fn(async () => ({ ok: true as const, data: QUESTIONS })),
    ...overrides,
  };
}

const render = (overrides?: Partial<SprintWizardFormsStepProps>) =>
  renderToStaticMarkup(<SprintWizardFormsStep {...props(overrides)} />);

const renderForm = (typeKey: "teammate" | "self" | "mentor", endsOn = "", questions = QUESTIONS) =>
  renderToStaticMarkup(
    <PreviewForm typeKey={typeKey} option={OPTIONS[typeKey][0]!} endsOn={endsOn} questions={questions} />,
  );

type ChangeProps = {
  id?: string;
  onChange?: (event: { target: { value: string } }) => void;
  onClick?: () => void;
  onBack?: () => void;
  children?: ReactNode;
};
function findById(node: ReactNode, id: string): ReactElement<ChangeProps> | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findById(child, id);
      if (found) return found;
    }
    return null;
  }
  if (!isValidElement<ChangeProps>(node)) return null;
  if (node.props.id === id) return node;
  return findById(node.props.children, id);
}

/** First element whose props pass `test` (walks children only, like findById). */
function findBy(node: ReactNode, test: (props: ChangeProps) => boolean): ReactElement<ChangeProps> | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findBy(child, test);
      if (found) return found;
    }
    return null;
  }
  if (!isValidElement<ChangeProps>(node)) return null;
  if (test(node.props)) return node;
  return findBy(node.props.children, test);
}

describe("SprintWizardFormsStep", () => {
  it("shows one labelled select per selected type, in display order", () => {
    const html = render();
    expect(html).toMatch(/<h2[^>]*>Formlar<\/h2>/);
    expect(html.match(/data-slot="form-choice"/g)).toHaveLength(3);
    expect(html.indexOf(">Öz<")).toBeLessThan(html.indexOf(">Akran<"));
    expect(html).toContain('for="sprint-wizard-form-teammate"');
    expect(html).toMatch(/<select[^>]*id="sprint-wizard-form-teammate"/);
    expect(html).toContain("Güz 2026 · Akran");
    expect(html).toContain("Soru havuzu · Akran");
    expect(html).not.toContain("Devam et");
  });

  it("'Önizle' opens the preview in the wizard: a button, no new tab and no link away (Efe, 21 Ara)", () => {
    const html = render({ choices: { teammate: "bank" } });
    expect(html).not.toContain("target=\"_blank\"");
    expect(html).not.toContain("<a ");
    expect(html).toMatch(/<button type="button"[^>]*>.*?Önizle<span class="sr-only">: Soru havuzu · Akran<\/span><\/button>/);

    const onPreviewChange = vi.fn();
    const tree = SprintWizardFormsStep(props({ onPreviewChange }));
    findBy(tree, (p) => typeof p.onClick === "function")?.props.onClick?.();
    expect(onPreviewChange).toHaveBeenCalledWith("self");
  });

  it("the open preview has 'Geri dön' on top and loads the questions (nothing comes with the page)", () => {
    const loadPreview = vi.fn();
    const html = render({ previewKey: "teammate", loadPreview });
    expect(html).toMatch(/<h2[^>]*>Formlar<\/h2>/);
    expect(html).toContain('data-slot="form-preview"');
    expect(html.indexOf("Geri dön")).toBeLessThan(html.indexOf("Akran formu önizlemesi"));
    expect(html).toContain(PREVIEW_LOADING_LABEL);
    // The choices are not shown while previewing.
    expect(html).not.toContain('data-slot="form-choice"');
    // The options carry only where to read the questions, never the questions.
    expect(JSON.stringify(OPTIONS)).not.toContain("Toplantılara");
    expect(OPTIONS.teammate.map((item) => item.preview)).toEqual([
      { source: "period", periodId: PERIOD_ID },
      { source: "bank" },
    ]);
  });

  it("previewInput: the type and the option's source", () => {
    expect(previewInput("teammate", { source: "period", periodId: PERIOD_ID })).toEqual({
      source: "period",
      typeKey: "teammate",
      periodId: PERIOD_ID,
    });
    expect(previewInput("mentor", { source: "bank" })).toEqual({ source: "bank", typeKey: "mentor" });
  });

  it("'Geri dön' closes the preview; the choices come back as they were (the wizard keeps them)", () => {
    const onPreviewChange = vi.fn();
    const choices = { teammate: "bank" };
    const preview = SprintWizardFormsStep(props({ previewKey: "teammate", choices, onPreviewChange }));
    findBy(preview, (p) => typeof p.onBack === "function")?.props.onBack?.();
    expect(onPreviewChange).toHaveBeenCalledWith(null);

    const back = render({ previewKey: null, choices });
    expect(back.match(/data-slot="form-choice"/g)).toHaveLength(3);
    expect(back).toMatch(/<option value="bank" selected="">Soru havuzu · Akran<\/option>/);
  });

  it("disables 'Önizle' for the default form and says why", () => {
    const html = render({ types: ["technical"] });
    expect(html).toContain("Varsayılan form");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>.*Önizle.*bu form için önizleme yok/);
  });

  it("reports the chosen value", () => {
    const onChange = vi.fn();
    const select = findById(SprintWizardFormsStep(props({ onChange })), "sprint-wizard-form-teammate");
    select?.props.onChange?.({ target: { value: "bank" } });
    expect(onChange).toHaveBeenCalledWith("teammate", "bank");
  });
});

describe("PreviewForm: the participant's own form, nothing saved (Efe, 21 Ara)", () => {
  it("renders EvaluationForm with the participant header, fields and a disabled send", () => {
    const html = renderForm("teammate", "2026-12-17");
    expect(html).toContain("Güz 2026 · Akran · 2 soru.");
    // Header: relation, "Anonim", a neutral ratee, live count, deadline; the anonymity note.
    expect(html).toContain(">Akran</span>");
    expect(html).toContain("Anonim");
    expect(html).toContain(PREVIEW_RATEE_NAME);
    expect(html).toContain(">0/2</p>");
    expect(html).toContain("Bitiş <time");
    expect(html).toContain(ANONYMITY_NOTICES.teammate);
    // Fields: the 1–5 scale, "Değerlendiremiyorum", the open ended text box.
    expect(html).toContain("Toplantılara hazırlıklı gelir.");
    expect(html).toContain("Hiç katılmıyorum");
    expect(html).toContain("Değerlendiremiyorum");
    expect(html).toContain("<textarea");
    // Nothing is saved or sent.
    expect(html).toContain(PREVIEW_NOT_SENT_LABEL);
    expect(html).toMatch(/<button type="submit"[^>]* disabled=""[^>]*>.*?Gönder<\/button>/);
    expect(html).not.toContain("Taslak olarak kaydet");
  });

  it("a two-way type previews one relation at a time; the forward one first", () => {
    const html = renderForm("mentor");
    expect(html).toMatch(/<select[^>]*id="sprint-wizard-form-preview-relation-mentor"/);
    expect(html).toContain(">Mentor → Üye</option>");
    expect(html).toContain(">Üye → Mentor</option>");
    expect(html).toContain("Mentor sorusu");
    expect(html).not.toContain("Mentorun nasıl destek verdi?");
    // Mentor → üye is not anonymous.
    expect(html).toContain(ANONYMITY_NOTICES.mentor);
  });

  it("shows multiple choice options as the participant sees them", () => {
    const html = renderForm("mentor", "", [QUESTIONS[3]!]);
    expect(html).toContain("Mentorun nasıl destek verdi?");
    expect(html).toContain("Düzenli görüşme");
    expect(html).toContain("Kod incelemesi");
    expect(html).toContain(ANONYMITY_NOTICES.member_to_mentor);
  });

  it("self shows 'Kendin' and no relation select", () => {
    const html = renderForm("self");
    expect(html).toContain("Kendin");
    expect(html).not.toContain(PREVIEW_RATEE_NAME);
    expect(html).not.toContain("sprint-wizard-form-preview-relation-self");
  });

  it("says so when the loaded form has no question for the type", () => {
    expect(renderForm("teammate", "", [])).toContain(PREVIEW_EMPTY_LABEL);
  });

  it("previewDeadline: the Takvim closing day, or a note before it is set", () => {
    expect(previewDeadline("2026-12-17")).toEqual({
      label: "17.12.2026 18:00",
      iso: "2026-12-17T18:00:00+03:00",
    });
    expect(previewDeadline("")).toEqual({ label: "takvim adımında seçilir", iso: "" });
  });
});

describe("Soru seç buttons (Efe, 21 Ara)", () => {
  it("each row has 'Soru seç'; with picked questions 'Soruları değiştir' and 'Temizle'", () => {
    const onPickQuestions = vi.fn();
    const html = render({ onPickQuestions, onClearQuestions: () => {}, selectedQuestions: { teammate: ["a"] } });
    expect(html.match(/>Soru seç<span class="sr-only">/g)).toHaveLength(2);
    expect(html).toContain("Soruları değiştir<span class=\"sr-only\">: Akran</span>");
    expect(html.match(/Temizle<span/g)).toHaveLength(1);
    // Without the callbacks there is no picker button.
    expect(render()).not.toContain("Soru seç");
  });

  it("'Seçilen sorular' previews the picked ids", () => {
    expect(previewInput("teammate", { source: "selected", questionIds: ["a"] })).toEqual({
      source: "selected",
      typeKey: "teammate",
      questionIds: ["a"],
    });
  });
});

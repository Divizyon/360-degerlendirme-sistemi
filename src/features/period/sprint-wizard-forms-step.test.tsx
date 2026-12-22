import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ANONYMITY_NOTICES } from "./anonymity-notice";
import { PREVIEW_NOT_SENT_LABEL } from "./evaluation-form";
import type { EvaluationOption, QuestionType } from "./evaluation-form-types";
import type { SprintWizardPreviewQuestion, SprintWizardQuestionPool } from "./sprint-wizard-forms";
import {
  NOT_PICKABLE_LABEL,
  PREVIEW_EMPTY_LABEL,
  PREVIEW_RATEE_NAME,
  PreviewForm,
  previewDeadline,
  SprintWizardFormsStep,
  type SprintWizardFormsStepProps,
} from "./sprint-wizard-forms-step";

const POOL: SprintWizardQuestionPool = [
  { id: "t1", raterTypes: ["teammate"] },
  { id: "s1", raterTypes: ["self", "teammate"] },
];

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
    pool: POOL,
    ...overrides,
  };
}

const render = (overrides?: Partial<SprintWizardFormsStepProps>) =>
  renderToStaticMarkup(<SprintWizardFormsStep {...props(overrides)} />);

const renderForm = (typeKey: "teammate" | "self" | "mentor", endsOn = "", questions = QUESTIONS) =>
  renderToStaticMarkup(
    <PreviewForm typeKey={typeKey} title="Sprint 3 · Akran" endsOn={endsOn} questions={questions} />,
  );

type ClickProps = { onClick?: () => void; children?: ReactNode };
/** Every element with an onClick, in tree order (the step has no hooks). */
function clickables(node: ReactNode): ReactElement<ClickProps>[] {
  if (Array.isArray(node)) return node.flatMap(clickables);
  if (!isValidElement<ClickProps>(node)) return [];
  const own = typeof node.props.onClick === "function" ? [node] : [];
  return [...own, ...clickables(node.props.children)];
}

// Efe (21 Ara): no form select and no "Önizle"; a row is the type, its questions and "Soru seç".
describe("SprintWizardFormsStep", () => {
  it("shows one row per selected type in display order: name, question count and source", () => {
    const html = render();
    expect(html).toMatch(/<h2[^>]*>Formlar<\/h2>/);
    expect(html).toContain("Soru seçmediğin türler soru havuzundaki aktif sorularını sorar.");
    expect(html.match(/data-slot="form-choice"/g)).toHaveLength(3);
    expect(html.indexOf(">Öz<")).toBeLessThan(html.indexOf(">Akran<"));
    expect(html).toContain(">2 soru · Soru havuzu<");
    expect(html).toContain(">1 soru · Soru havuzu<");
    expect(html).toContain(">Soru yok · Soru havuzu<");
    expect(html).not.toContain("<select");
    expect(html).not.toContain("Önizle");
    expect(html).not.toContain("Devam et");
  });

  it("each row has 'Soru seç'; with own questions 'Soruları değiştir' and 'Temizle'", () => {
    const html = render({ onPickQuestions: () => {}, onClearQuestions: () => {}, selectedQuestions: { teammate: ["t1"] } });
    // Not for Teknik: no bank question can belong to it.
    expect(html.match(/>Soru seç<span class="sr-only">/g)).toHaveLength(1);
    expect(html).not.toContain(": Teknik</span>");
    expect(html).toContain(NOT_PICKABLE_LABEL);
    expect(html).toContain("Soruları değiştir<span class=\"sr-only\">: Akran</span>");
    expect(html).toContain(">1 soru · Seçilen sorular<");
    expect(html.match(/Temizle<span/g)).toHaveLength(1);
    // Without the callbacks there is no picker button.
    expect(render()).not.toContain("<button");
  });

  it("calls the picker and 'Temizle' with the row's type", () => {
    const onPickQuestions = vi.fn();
    const onClearQuestions = vi.fn();
    const buttons = clickables(
      SprintWizardFormsStep(props({ types: ["teammate"], onPickQuestions, onClearQuestions, selectedQuestions: { teammate: [] } })),
    );
    buttons.forEach((button) => button.props.onClick?.());
    expect(onPickQuestions).toHaveBeenCalledWith("teammate");
    expect(onClearQuestions).toHaveBeenCalledWith("teammate");
  });

  it("says when the bank could not be read", () => {
    expect(render({ pool: [], poolError: "Soru havuzu yüklenemedi." })).toContain("Soru havuzu yüklenemedi.");
  });
});

describe("PreviewForm: the participant's own form, nothing saved (Efe, 21 Ara)", () => {
  it("renders EvaluationForm with the participant header, fields and a disabled send", () => {
    const html = renderForm("teammate", "2026-12-17");
    expect(html).toContain("2 soru. Değerlendirmeyi yapan kişi formu böyle görür");
    expect(html).toContain("Sprint 3 · Akran");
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

  it("puts the given tools in each question box, with the ids shown in the relation (Kontrol edits)", () => {
    const html = renderToStaticMarkup(
      <PreviewForm
        typeKey="mentor"
        title="Sprint 3"
        endsOn=""
        questions={QUESTIONS}
        renderQuestionTools={(id, shown) => <span data-tool={`${id}|${shown.join(",")}`} />}
      />,
    );
    // Mentor → Üye is shown first: only m1, so the tool sees only m1.
    expect(html).toContain('data-tool="m1|m1"');
    expect(html).not.toContain('data-tool="m2');
    // The tool sits inside the question's box.
    expect(html).toMatch(/id="question-block-m1"[^>]*><span data-tool="m1\|m1"><\/span>/);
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

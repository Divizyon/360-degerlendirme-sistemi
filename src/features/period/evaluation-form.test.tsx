import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { EvaluationForm, PREVIEW_NOT_SENT_LABEL } from "./evaluation-form";
import type { EvaluationQuestion } from "./evaluation-form-types";

const questions: EvaluationQuestion[] = [
  { id: "q1", body: "Fikirlerini açıkça paylaşır.", position: 1, question_type: "scale", options: [], competencyName: "İletişim" },
  { id: "q2", body: "Neyi daha iyi yapabilir?", position: 2, question_type: "open_ended", options: [] },
];

describe("EvaluationForm (prototype layout)", () => {
  it("renders the summary with live counts, competency tags and both footer buttons", () => {
    const renderSummary = vi.fn(({ answered, total }: { answered: number; total: number }) => (
      <p data-summary>{`${answered}/${total}`}</p>
    ));
    const html = renderToStaticMarkup(
      <EvaluationForm
        questions={questions}
        initialAnswers={{ q1: { kind: "score", value: 4 } }}
        onAutosave={vi.fn()}
        onSubmit={vi.fn()}
        renderSummary={renderSummary}
        onDraftSaved={vi.fn()}
      />,
    );
    expect(html).toContain(">1/2</p>");
    expect(html).toContain("İletişim");
    expect(html).toContain('placeholder="Düşüncelerini yaz…"');
    expect(html).toContain("Taslak olarak kaydet");
    expect(html).toContain("Gönder");
    // Count is in the summary, not repeated in the bottom bar.
    expect(html).not.toContain("Yanıtlanan:");
  });

  it("hides the draft and send buttons when read only", () => {
    const html = renderToStaticMarkup(
      <EvaluationForm questions={questions} onAutosave={vi.fn()} onSubmit={vi.fn()} readOnly onDraftSaved={vi.fn()} />,
    );
    expect(html).not.toContain("Taslak olarak kaydet");
    expect(html).not.toContain(">Gönder<");
  });

  it("keeps the old bottom counter and no draft button without the new props", () => {
    const html = renderToStaticMarkup(
      <EvaluationForm questions={questions} onAutosave={vi.fn()} onSubmit={vi.fn()} />,
    );
    expect(html).toContain("Yanıtlanan:");
    expect(html).not.toContain("Taslak olarak kaydet");
  });

  it("preview: answers look fillable, nothing is saved or sent (sprint wizard, Efe 21 Ara)", () => {
    const onAutosave = vi.fn();
    const onSubmit = vi.fn();
    const html = renderToStaticMarkup(
      <EvaluationForm
        questions={questions}
        onAutosave={onAutosave}
        onSubmit={onSubmit}
        onDraftSaved={vi.fn()}
        renderSummary={({ answered, total }) => <p data-summary>{`${answered}/${total}`}</p>}
        preview
      />,
    );
    // Same fields as the participant's form, not disabled.
    expect(html).toContain("Hiç katılmıyorum");
    expect(html).toContain('placeholder="Düşüncelerini yaz…"');
    expect(html).not.toMatch(/<textarea[^>]* disabled=""/);
    // Bar: the preview note in place of the autosave status, no draft, "Gönder" disabled.
    expect(html).toContain(PREVIEW_NOT_SENT_LABEL);
    expect(html).not.toContain("Taslak olarak kaydet");
    expect(html).toMatch(/<button type="submit"[^>]* disabled=""[^>]*>.*?Gönder<\/button>/);
    expect(html).not.toContain("Formun ilk açılış ve gönderim zamanı kaydedilir.");
    expect(onAutosave).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

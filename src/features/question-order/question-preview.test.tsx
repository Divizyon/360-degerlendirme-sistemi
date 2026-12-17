import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { QuestionView } from "@/features/period-question/load-questions";
import { RATER_TYPE_LABELS, RATER_TYPES } from "@/lib/rater-types";

import { QuestionPreview } from "./question-preview";

function question(overrides: Partial<QuestionView> = {}): QuestionView {
  return {
    id: "q1",
    position: 1,
    body: "Ekip içinde fikirlerini açıkça paylaşır.",
    questionType: "multiple_choice",
    competencyId: "c1",
    competencyName: "İletişim",
    relations: ["self"],
    allowMultiple: false,
    options: [
      { id: "o1", label: "Her zaman", nextQuestionId: null, endsForm: false, score: 5 },
      { id: "o2", label: "Bazen", nextQuestionId: null, endsForm: false, score: 3 },
    ],
    ...overrides,
  };
}

function render(questions: QuestionView[]): string {
  return renderToStaticMarkup(<QuestionPreview questions={questions} problems={[]} />);
}

describe("QuestionPreview design rules (Tasarım Uyum 6)", () => {
  it("renders the relation picker with the shared Chip, self selected", () => {
    const html = render([question()]);

    expect(html.match(/data-slot="chip"/g)).toHaveLength(RATER_TYPES.length);
    expect(html).toContain(`aria-pressed="true"`);
    expect(html).toMatch(new RegExp(`aria-pressed="true"[^>]*>${RATER_TYPE_LABELS.self}<`));
    // 34px chip, 44px clickable area through the ::after layer.
    expect(html).toContain("after:h-11");
    expect(html).not.toContain("rounded-full border border-[var(--border-card)]");
  });

  it("draws single-choice options as 20px circles with a 2px --border-strong edge in 44px rows", () => {
    const html = render([question()]);

    // Two options + "Değerlendiremiyorum".
    expect(html.match(/size-5 shrink-0 border-2 border-\[var\(--border-strong\)\]/g)).toHaveLength(3);
    expect(html.match(/rounded-full/g)).toHaveLength(3);
    expect(html.match(/min-h-11/g)).toHaveLength(3);
  });

  it("uses 4px squares for multiple choice options", () => {
    const html = render([question({ allowMultiple: true })]);

    expect(html.match(/rounded-\[var\(--radius-field\)\]/g)).toHaveLength(2);
  });

  it("uses no raw colour values", () => {
    const html = render([question()]);

    expect(html).not.toMatch(/\b(bg|text|border)-(white|black)\b/);
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
  });
});

import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { SprintWizardPreviewQuestion, SprintWizardQuestionPool } from "./sprint-wizard-forms";
import {
  REMOVE_NOTE,
  REVIEW_EMPTY_LABEL,
  REVIEW_LOADING_LABEL,
  ReviewQuestionList,
  shownQuestions,
  SprintWizardReviewQuestions,
  type SprintWizardReviewQuestionsProps,
} from "./sprint-wizard-review-questions";

const POOL: SprintWizardQuestionPool = [
  { id: "t1", raterTypes: ["teammate"] },
  { id: "s1", raterTypes: ["self", "teammate"] },
];

const question = (id: string, body: string, raterTypes: string[]): SprintWizardPreviewQuestion => ({
  id,
  body,
  position: 1,
  question_type: "scale",
  competencyName: "İletişim",
  options: [],
  raterTypes,
});

function props(overrides: Partial<SprintWizardReviewQuestionsProps> = {}): SprintWizardReviewQuestionsProps {
  return {
    types: ["teammate", "self", "technical"],
    pool: POOL,
    selectedQuestions: {},
    onChange: () => {},
    title: "Sprint 3 · Marketplace",
    endsOn: "2026-12-30",
    load: vi.fn(async () => ({ ok: true as const, data: [] })),
    ...overrides,
  };
}

const render = (overrides?: Partial<SprintWizardReviewQuestionsProps>) =>
  renderToStaticMarkup(<SprintWizardReviewQuestions {...props(overrides)} />);

type ClickProps = { onClick?: () => void; "aria-label"?: string; children?: ReactNode };
function clickables(node: ReactNode): ReactElement<ClickProps>[] {
  if (Array.isArray(node)) return node.flatMap(clickables);
  if (!isValidElement<ClickProps>(node)) return [];
  const own = typeof node.props.onClick === "function" ? [node] : [];
  return [...own, ...clickables(node.props.children)];
}

// Efe (21 Ara): the Kontrol step previews every type's questions and lets them be edited.
describe("SprintWizardReviewQuestions", () => {
  it("has a tab per selected type with its question count; the first type is shown", () => {
    const html = render();
    expect(html).toMatch(/<h2[^>]*>Sorular<\/h2>/);
    expect(html).toContain('role="group" aria-label="Soruları gösterilen tür"');
    const tabs = html.match(/<button type="button" aria-pressed="(true|false)"[^>]*>.*?<\/button>/g) ?? [];
    expect(tabs.map((tab) => tab.replace(/<[^>]+>/g, ""))).toEqual(["Öz(1)", "Akran(2)", "Teknik(0)"]);
    expect(tabs[0]).toContain('aria-pressed="true"');
    expect(html).toContain('aria-label="Öz soruları"');
  });

  it("says that 'Çıkar' takes a question out of every type, not out of the bank", () => {
    expect(render()).toContain(REMOVE_NOTE);
    expect(REMOVE_NOTE).toBe("Çıkar, soruyu bu değerlendirmenin tüm türlerinden çıkarır; soru havuzundan silinmez.");
  });

  it("loads the shown type's questions (nothing comes with the page)", () => {
    expect(render()).toContain(REVIEW_LOADING_LABEL);
  });

  it("a type without questions says so and offers 'Soru seç'", () => {
    const html = render({ types: ["technical"], onPickQuestions: () => {} });
    expect(html).toContain(REVIEW_EMPTY_LABEL);
    expect(html).not.toContain(REVIEW_LOADING_LABEL);
    expect(html).toContain("Soru seç<span class=\"sr-only\">: Teknik</span>");
  });

  it("an emptied type (own empty list) shows no questions", () => {
    expect(render({ types: ["self"], selectedQuestions: { self: [] } })).toContain(REVIEW_EMPTY_LABEL);
  });
});

describe("shownQuestions", () => {
  it("keeps the type's order and only loaded questions the type asks", () => {
    const loaded = {
      t1: question("t1", "Akran sorusu", ["teammate"]),
      s1: question("s1", "Ortak soru", ["self", "teammate"]),
    };
    expect(shownQuestions("teammate", ["s1", "t1", "gone"], loaded).map((item) => item.id)).toEqual(["s1", "t1"]);
    // t1 is not asked in Öz even when its id is in the list.
    expect(shownQuestions("self", ["t1", "s1"], loaded).map((item) => item.id)).toEqual(["s1"]);
  });
});

describe("ReviewQuestionList", () => {
  const questions = [question("a", "Birinci soru", ["teammate"]), question("b", "İkinci soru", ["teammate"])];

  it("numbers the questions in order with their competency", () => {
    const html = renderToStaticMarkup(<ReviewQuestionList questions={questions} onMove={() => {}} onRemove={() => {}} />);
    expect(html.match(/data-slot="review-question"/g)).toHaveLength(2);
    expect(html.indexOf("Birinci soru")).toBeLessThan(html.indexOf("İkinci soru"));
    expect(html).toContain(">1.</span>");
    expect(html).toContain("İletişim");
  });

  it("disables 'Yukarı' on the first and 'Aşağı' on the last question", () => {
    const html = renderToStaticMarkup(<ReviewQuestionList questions={questions} onMove={() => {}} onRemove={() => {}} />);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Yukarı taşı: Birinci soru"/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Aşağı taşı: İkinci soru"/);
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*aria-label="Aşağı taşı: Birinci soru"/);
  });

  it("reports moves and removals with the question id", () => {
    const onMove = vi.fn();
    const onRemove = vi.fn();
    const byLabel = new Map(
      clickables(ReviewQuestionList({ questions, onMove, onRemove })).map((button) => [button.props["aria-label"], button]),
    );
    byLabel.get("Aşağı taşı: Birinci soru")?.props.onClick?.();
    byLabel.get("Yukarı taşı: İkinci soru")?.props.onClick?.();
    byLabel.get("Çıkar: İkinci soru")?.props.onClick?.();
    expect(onMove.mock.calls).toEqual([
      ["a", 1],
      ["b", -1],
    ]);
    expect(onRemove).toHaveBeenCalledWith("b");
  });
});

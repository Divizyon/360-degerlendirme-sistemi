import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { SprintWizardPreviewQuestion, SprintWizardQuestionPool } from "./sprint-wizard-forms";
import { NOT_PICKABLE_LABEL } from "./sprint-wizard-forms-step";
import {
  REMOVE_NOTE,
  REVIEW_EMPTY_LABEL,
  REVIEW_LOADING_LABEL,
  QuestionTools,
  shownQuestions,
  SprintWizardReviewQuestions,
  type SprintWizardReviewQuestionsProps,
} from "./sprint-wizard-review-questions";

// Text between tags (collected, not stripped: no sanitizer-like replace; CodeQL
// js/incomplete-multi-character-sanitization). Same result for markup that starts and ends with a tag.
function textOf(markup: string): string {
  return Array.from(markup.matchAll(/>([^<]*)</g), (match) => match[1]).join("");
}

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
    expect(tabs.map((tab) => textOf(tab))).toEqual(["Öz(1)", "Akran(2)", "Teknik(0)"]);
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
    const html = render({ types: ["mentor"], onPickQuestions: () => {} });
    expect(html).toContain(REVIEW_EMPTY_LABEL);
    expect(html).not.toContain(REVIEW_LOADING_LABEL);
    expect(html).toContain("Soru seç<span class=\"sr-only\">: Mentor</span>");
  });

  it("a type no bank question can belong to (Teknik) has no 'Soru seç'", () => {
    const html = render({ types: ["technical"], onPickQuestions: () => {} });
    expect(html).toContain(NOT_PICKABLE_LABEL);
    expect(html).not.toContain("Soru seç<span");
    expect(html).not.toContain(REVIEW_EMPTY_LABEL);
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

describe("QuestionTools", () => {
  const tools = (first: boolean, last: boolean, onMove = vi.fn(), onRemove = vi.fn()) => ({
    element: <QuestionTools body="Birinci soru" first={first} last={last} onMove={onMove} onRemove={onRemove} />,
    onMove,
    onRemove,
  });

  it("puts 'Yukarı', 'Aşağı' and 'Çıkar' on the question box, named after the question", () => {
    const html = renderToStaticMarkup(tools(false, false).element);
    expect(html).toContain('data-slot="question-tools"');
    expect(html).toContain('aria-label="Yukarı taşı: Birinci soru"');
    expect(html).toContain('aria-label="Aşağı taşı: Birinci soru"');
    expect(html).toContain('aria-label="Çıkar: Birinci soru"');
    expect(html).not.toContain('disabled=""');
  });

  it("disables 'Yukarı' on the first and 'Aşağı' on the last question", () => {
    expect(renderToStaticMarkup(tools(true, false).element)).toMatch(
      /<button[^>]*disabled=""[^>]*aria-label="Yukarı taşı: Birinci soru"/,
    );
    expect(renderToStaticMarkup(tools(false, true).element)).toMatch(
      /<button[^>]*disabled=""[^>]*aria-label="Aşağı taşı: Birinci soru"/,
    );
  });

  it("shows Dahil with the weight input, or Hariç without it", () => {
    const included = renderToStaticMarkup(
      <QuestionTools
        body="Birinci soru"
        first
        last
        onMove={vi.fn()}
        onRemove={vi.fn()}
        scoring="included"
        weight={{ value: "33.33", onChange: vi.fn() }}
      />,
    );
    expect(included).toContain("Puanlamaya dahil");
    expect(included).toMatch(/value="33.33"[^>]*aria-label="Ağırlık \(%\): Birinci soru"|aria-label="Ağırlık \(%\): Birinci soru"[^>]*value="33.33"/);
    expect(included).not.toContain('aria-invalid="true"');

    const wrong = renderToStaticMarkup(
      <QuestionTools body="B" first last onMove={vi.fn()} onRemove={vi.fn()} scoring="included" weight={{ value: "0", onChange: vi.fn() }} />,
    );
    expect(wrong).toContain('aria-invalid="true"');

    const excluded = renderToStaticMarkup(
      <QuestionTools body="B" first last onMove={vi.fn()} onRemove={vi.fn()} scoring="excluded" />,
    );
    expect(excluded).toContain("Puanlama dışı");
    expect(excluded).not.toContain("<input");
  });

  it("reports moves and the removal", () => {
    const { onMove, onRemove } = tools(false, false);
    const byLabel = new Map(
      clickables(QuestionTools({ body: "Birinci soru", first: false, last: false, onMove, onRemove })).map((button) => [
        button.props["aria-label"],
        button,
      ]),
    );
    byLabel.get("Yukarı taşı: Birinci soru")?.props.onClick?.();
    byLabel.get("Aşağı taşı: Birinci soru")?.props.onClick?.();
    byLabel.get("Çıkar: Birinci soru")?.props.onClick?.();
    expect(onMove.mock.calls).toEqual([[-1], [1]]);
    expect(onRemove).toHaveBeenCalledOnce();
  });
});

import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { buildSprintWizardFormOptions } from "./sprint-wizard-forms";
import { SprintWizardFormsStep, type SprintWizardFormsStepProps } from "./sprint-wizard-forms-step";

const question = (id: string, body: string, questionType = "scale") => ({
  id,
  body,
  questionType,
  competencyName: "İletişim",
});

const OPTIONS = buildSprintWizardFormOptions({
  iterations: [{ id: 8, name: "Güz 2026 Dönemi" }],
  periodQuestions: [
    {
      periodId: "p1",
      iterationId: 8,
      periodCreatedAt: "2026-12-01",
      raterTypes: ["teammate", "self"],
      question: question("q1", "Toplantılara hazırlıklı gelir."),
    },
    {
      periodId: "p1",
      iterationId: 8,
      periodCreatedAt: "2026-12-01",
      raterTypes: ["teammate"],
      question: question("q2", "Güçlü yönleri neler?", "open_ended"),
    },
  ],
  bankQuestions: [{ raterTypes: ["teammate"], question: question("b1", "Havuzdaki soru") }],
});

function props(overrides: Partial<SprintWizardFormsStepProps> = {}): SprintWizardFormsStepProps {
  return {
    types: ["teammate", "self", "technical"],
    options: OPTIONS,
    choices: {},
    onChange: () => {},
    previewKey: null,
    onPreviewChange: () => {},
    ...overrides,
  };
}

const render = (overrides?: Partial<SprintWizardFormsStepProps>) =>
  renderToStaticMarkup(<SprintWizardFormsStep {...props(overrides)} />);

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

  it("shows the chosen form's questions in the card with 'Geri dön' on top", () => {
    const html = render({ previewKey: "teammate" });
    expect(html).toMatch(/<h2[^>]*>Formlar<\/h2>/);
    expect(html).toContain('data-slot="form-preview"');
    expect(html.indexOf("Geri dön")).toBeLessThan(html.indexOf("Toplantılara hazırlıklı gelir."));
    expect(html).toContain("Akran formu önizlemesi");
    expect(html).toContain("Güz 2026 · Akran · 2 soru.");
    expect(html).toContain("Güçlü yönleri neler?");
    expect(html).toContain("İletişim · Açık uçlu");
    // The choices are not shown while previewing.
    expect(html).not.toContain('data-slot="form-choice"');
    // The bank option previews its own questions.
    expect(render({ previewKey: "teammate", choices: { teammate: "bank" } })).toContain("Havuzdaki soru");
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

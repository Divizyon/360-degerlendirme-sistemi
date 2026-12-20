import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { buildSprintWizardFormOptions } from "./sprint-wizard-forms";
import { SprintWizardFormsStep, type SprintWizardFormsStepProps } from "./sprint-wizard-forms-step";

const OPTIONS = buildSprintWizardFormOptions({
  iterations: [{ id: 8, name: "Güz 2026 Dönemi" }],
  periodQuestions: [{ periodId: "p1", iterationId: 8, periodCreatedAt: "2026-12-01", raterTypes: ["teammate", "self"] }],
  bankQuestions: [{ raterTypes: ["teammate"] }],
});

function props(overrides: Partial<SprintWizardFormsStepProps> = {}): SprintWizardFormsStepProps {
  return { types: ["teammate", "self", "technical"], options: OPTIONS, choices: {}, onChange: () => {}, ...overrides };
}

const render = (overrides?: Partial<SprintWizardFormsStepProps>) =>
  renderToStaticMarkup(<SprintWizardFormsStep {...props(overrides)} />);

type ChangeProps = { id?: string; onChange?: (event: { target: { value: string } }) => void; children?: ReactNode };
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

  it("links 'Önizle' to the chosen form in a new tab", () => {
    const html = render({ choices: { teammate: "bank" } });
    expect(html).toMatch(/<a [^>]*href="\/soru-havuzu\?iliski=teammate"[^>]*target="_blank"[^>]*>.*Önizle/);
    expect(html).toMatch(/<a [^>]*href="\/donemler\/p1\/sorular"/);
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

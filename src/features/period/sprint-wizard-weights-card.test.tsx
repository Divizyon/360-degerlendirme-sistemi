import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { NO_WEIGHTED_TYPE_TEXT, SprintWizardTypeWeights, TYPE_WEIGHTS_TITLE } from "./sprint-wizard-weights-card";

describe("SprintWizardTypeWeights", () => {
  it("shows an input per scored type with its default and the total", () => {
    const html = renderToStaticMarkup(
      <SprintWizardTypeWeights types={["lead", "self", "teammate", "mentor"]} weights={{}} onChange={vi.fn()} />,
    );
    expect(html).toContain(TYPE_WEIGHTS_TITLE);
    expect(html).toMatch(/id="sprint-wizard-type-weight-self"[^>]*value="20"/);
    expect(html).toMatch(/id="sprint-wizard-type-weight-teammate"[^>]*value="40"/);
    expect(html).toMatch(/id="sprint-wizard-type-weight-mentor"[^>]*value="40"/);
    expect(html).not.toContain("sprint-wizard-type-weight-lead");
    expect(html).toMatch(/data-slot="type-weights-total"[^>]*>%100</);
    expect(html).not.toContain('aria-invalid="true"');
  });

  it("marks the inputs and says the total when it is not 100", () => {
    const html = renderToStaticMarkup(
      <SprintWizardTypeWeights types={["self", "teammate"]} weights={{ self: "10" }} onChange={vi.fn()} />,
    );
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain("Ağırlıkların toplamı %100 olmalıdır (şu an %60).");
    expect(html).toMatch(/data-slot="type-weights-total"[^>]*>%60</);
  });

  it("says so when no selected type is scored", () => {
    const html = renderToStaticMarkup(<SprintWizardTypeWeights types={["lead"]} weights={{}} onChange={vi.fn()} />);
    expect(html).toContain(NO_WEIGHTED_TYPE_TEXT);
    expect(html).not.toContain("<input");
  });
});

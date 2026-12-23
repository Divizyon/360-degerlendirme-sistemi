import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { answeredPercent, EvaluationFormHeader, headerInitials } from "./evaluation-form-header";

const base = {
  relationLabel: "Akran değerlendirmesi",
  raterType: "teammate" as const,
  rateeName: "Ece Tan",
  periodTitle: "Seed Sprint 3",
  deadlineLabel: "21 Ara 18:00",
  deadlineIso: "2026-12-21T15:00:00Z",
  answered: 3,
  total: 8,
};

describe("EvaluationFormHeader helpers", () => {
  it("computes the answered percent safely", () => {
    expect(answeredPercent(3, 8)).toBe(38);
    expect(answeredPercent(9, 8)).toBe(100);
    expect(answeredPercent(0, 0)).toBe(0);
  });

  it("uses initials, or Sen for a self evaluation", () => {
    expect(headerInitials("Ece Tan", "teammate")).toBe("ET");
    expect(headerInitials("çağla", "mentor")).toBe("Ç");
    expect(headerInitials("", "teammate")).toBe("?");
    expect(headerInitials("Ece Tan", "self")).toBe("Sen");
  });
});

describe("EvaluationFormHeader", () => {
  it("shows the relation, the anonymous mark, the ratee and the live count", () => {
    const html = renderToStaticMarkup(<EvaluationFormHeader {...base} />);
    expect(html).toContain("Akran değerlendirmesi");
    expect(html).toContain("Anonim");
    // The relation chip names the relation; no separate "Değerlendirilen" caption above the name.
    expect(html).not.toContain(">Değerlendirilen<");
    expect(html).toContain(">Ece Tan</h1>");
    expect(html).toContain("3/8");
    expect(html).toContain('aria-valuenow="38"');
    expect(html).toContain('dateTime="2026-12-21T15:00:00Z"');
  });

  it("does not claim anonymity for mentor and shows Kendin for self", () => {
    expect(renderToStaticMarkup(<EvaluationFormHeader {...base} raterType="mentor" />)).not.toContain("Anonim");
    const self = renderToStaticMarkup(<EvaluationFormHeader {...base} raterType="self" />);
    expect(self).toContain(">Kendin</h1>");
    expect(self).not.toContain(">Öz değerlendirme<");
  });
});

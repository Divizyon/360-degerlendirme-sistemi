import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { WEIGHT_BREAKDOWN_TEXT, WeightBreakdown } from "./weight-breakdown";
import { buildWeightBreakdown } from "./weight-breakdown-rows";

const WEIGHTS = [
  { typeId: "self", weight: 20 },
  { typeId: "teammate", weight: 40 },
  { typeId: "mentor", weight: 40 },
];

function render(breakdown: ReturnType<typeof buildWeightBreakdown>) {
  if (!breakdown) throw new Error("breakdown expected");
  return renderToStaticMarkup(<WeightBreakdown breakdown={breakdown} />);
}

describe("WeightBreakdown", () => {
  it("shows each counted type with weight and score, the formula and the types that do not count", () => {
    const html = render(
      buildWeightBreakdown(
        [
          { type: "self", status: "scored", score: 5 },
          { type: "teammate", status: "scored", score: 4.7 },
          { type: "mentor", status: "scored", score: 4.8 },
          { type: "baseline_inventory", status: "scored", score: 3.2 },
        ],
        WEIGHTS,
      ),
    );

    expect(html).toContain("Öz değerlendirme");
    expect(html).toContain("%20");
    expect(html).toContain("5,0");
    expect(html).toContain("%40");
    expect(html).toContain("4,7");
    expect(html).toContain(WEIGHT_BREAKDOWN_TEXT.formula);
    expect(html).toContain("Başlangıç envanteri");
    expect(html).toContain(WEIGHT_BREAKDOWN_TEXT.excluded);
    expect(html).toContain("data-excluded");
    expect(html).not.toContain(WEIGHT_BREAKDOWN_TEXT.peerHiddenNote);
    expect(html).not.toMatch(/#[0-9a-f]{3,6}\b/i);
  });

  it("shows a hidden peer row without a number and explains the overall score", () => {
    const html = render(
      buildWeightBreakdown(
        [
          { type: "self", status: "scored", score: 5 },
          { type: "teammate", status: "hidden" },
          { type: "mentor", status: "scored", score: 4.8 },
        ],
        WEIGHTS,
      ),
    );

    expect(html).toContain(WEIGHT_BREAKDOWN_TEXT.hidden);
    expect(html).toContain(WEIGHT_BREAKDOWN_TEXT.peerHiddenNote);
  });

  it("says why the overall score is missing when a counted type has no score", () => {
    const html = render(buildWeightBreakdown([{ type: "self", status: "scored", score: 5 }], WEIGHTS));

    expect(html).toContain(WEIGHT_BREAKDOWN_TEXT.missing);
    expect(html).toContain(WEIGHT_BREAKDOWN_TEXT.missingNote);
  });
});

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { OVERVIEW_NODE_RING_CLASSES, OverviewNodeRing, PeriodOverviewLegend } from "./period-overview-legend";

describe("PeriodOverviewLegend", () => {
  it("lists closed, open and draft with their rings, in order", () => {
    const html = renderToStaticMarkup(<PeriodOverviewLegend />);
    expect(html).toContain('aria-label="Durum renkleri"');
    const labels = [...html.matchAll(/<\/span>(Kapandı|Açık|Taslak)<\/li>/g)].map((match) => match[1]);
    expect(labels).toEqual(["Kapandı", "Açık", "Taslak"]);
    expect(html).toContain('data-tone="done"');
    expect(html).toContain('data-tone="open"');
    expect(html).toContain('data-tone="draft"');
  });

  it("uses tokens only: success, accent and a neutral border", () => {
    expect(OVERVIEW_NODE_RING_CLASSES).toEqual({
      done: "border-[var(--status-success-fg)]",
      open: "border-[var(--accent-default)]",
      draft: "border-[var(--border-strong)]",
    });
    const html = renderToStaticMarkup(<OverviewNodeRing tone="open" />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("border-[var(--accent-default)]");
    expect(html).toContain("bg-transparent");
    expect(html).not.toMatch(/#[0-9a-f]{3,6}/i);
  });
});

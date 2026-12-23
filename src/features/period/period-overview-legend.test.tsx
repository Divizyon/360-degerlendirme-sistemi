import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { OVERVIEW_NODE_CLASSES, OverviewNodeRing, PeriodOverviewLegend } from "./period-overview-legend";

describe("PeriodOverviewLegend", () => {
  it("lists closed, open and draft with their nodes, in order", () => {
    const html = renderToStaticMarkup(<PeriodOverviewLegend />);
    expect(html).toContain('aria-label="Durum renkleri"');
    const labels = [...html.matchAll(/<\/span>(Kapandı|Açık|Taslak)<\/li>/g)].map((match) => match[1]);
    expect(labels).toEqual(["Kapandı", "Açık", "Taslak"]);
    expect(html).toContain('data-tone="done"');
    expect(html).toContain('data-tone="open"');
    expect(html).toContain('data-tone="draft"');
  });

  // Efe (23 Ara): the three statuses look different, not three empty rings.
  it("draws a filled check for closed, a pulsing dot for open and a dashed pencil for draft", () => {
    const done = renderToStaticMarkup(<OverviewNodeRing tone="done" />);
    expect(done).toContain("bg-[var(--status-success-fg)]");
    expect(done).toContain("lucide-check");
    const open = renderToStaticMarkup(<OverviewNodeRing tone="open" />);
    expect(open).toContain("bg-[var(--accent-default)]");
    // The pulse only with motion allowed; a still halo stays.
    expect(open).toContain("motion-safe:animate-ping motion-reduce:hidden");
    expect(open).toContain("ring-[var(--accent-subtle)]");
    const draft = renderToStaticMarkup(<OverviewNodeRing tone="draft" />);
    expect(draft).toContain("border-dashed");
    expect(draft).toContain("lucide-pencil-line");
    for (const html of [done, open, draft]) expect(html).not.toMatch(/#[0-9a-f]{3,6}/i);
    expect(Object.keys(OVERVIEW_NODE_CLASSES)).toEqual(["done", "open", "draft"]);
  });

  it("is decorative in the legend and names the status on the timeline", () => {
    expect(renderToStaticMarkup(<OverviewNodeRing tone="open" />)).toMatch(/^<span aria-hidden="true"/);
    expect(renderToStaticMarkup(<OverviewNodeRing tone="done" labelled />)).toMatch(/^<span role="img" aria-label="Durum: Kapandı"/);
  });
});

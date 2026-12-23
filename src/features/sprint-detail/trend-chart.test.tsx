// Sprint detayının puan seyri grafiği (088). Recharts sunucu render'ında SVG çizmiyor ve repoda jsdom yok; hook'suz gövde
// (TrendChartBody) doğrudan çağrılıp ürettiği Recharts öğe ağacı incelenir (sprint-sparkline.test kalıbı).
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Area, XAxis, YAxis, type DotItemDotProps, type XAxisTickContentProps } from "recharts";
import { describe, expect, it } from "vitest";

import { TREND_COLOR, TrendChartBody, trendDescription, trendDomain } from "./trend-chart";

type AnyProps = Record<string, unknown> & { children?: ReactNode };

function only(node: ReactNode, type: unknown): ReactElement<AnyProps> {
  const found: ReactElement<AnyProps>[] = [];
  const visit = (current: ReactNode) => {
    if (Array.isArray(current)) return current.forEach(visit);
    if (!isValidElement<AnyProps>(current)) return;
    if (current.type === type) found.push(current);
    visit(current.props.children);
  };
  visit(node);
  expect(found).toHaveLength(1);
  return found[0];
}

const POINTS = [
  { label: "Eylül", value: 4.08 },
  { label: "Ekim", value: 4.12 },
  { label: "Kasım", value: 4.2 },
  { label: "Aralık", value: 4.31 },
];

const tree = (points = POINTS) => TrendChartBody({ points, gradientId: "g1" });

function drawDot(index: number, value: number): string {
  const dot = only(tree(), Area).props.dot as (p: DotItemDotProps) => ReactNode;
  return renderToStaticMarkup(<svg>{dot({ cx: 50, cy: 40, index, value } as DotItemDotProps)}</svg>);
}

describe("TrendChartBody", () => {
  it("draws an orange area with a fading fill", () => {
    const area = only(tree(), Area);
    expect(area.props.stroke).toBe(TREND_COLOR);
    expect(area.props.fill).toBe("url(#g1)");
    expect(TREND_COLOR).toBe("var(--accent-default)");
  });

  it("labels every point and makes the last one big and bold", () => {
    const middle = drawDot(1, 4.12);
    expect(middle).toContain('data-trend-dot="point"');
    expect(middle).toContain("4,12");
    expect(middle).toContain('r="4"');

    const last = drawDot(3, 4.31);
    expect(last).toContain('data-trend-dot="last"');
    expect(last).toContain("font-bold");
    expect(last).toContain('r="6"');
    expect(last).toContain("4,31");
  });

  it("writes month names and makes the last one bold", () => {
    const tick = only(tree(), XAxis).props.tick as (p: XAxisTickContentProps) => ReactNode;
    const draw = (value: number) =>
      renderToStaticMarkup(<svg>{tick({ x: 10, y: 10, payload: { value } } as XAxisTickContentProps)}</svg>);
    expect(draw(0)).toContain("Eylül");
    expect(draw(0)).not.toContain("font-bold");
    expect(draw(3)).toContain("Aralık");
    expect(draw(3)).toContain("font-bold");
  });

  it("zooms the y axis to the values", () => {
    const domain = only(tree(), YAxis).props.domain as [number, number];
    expect(domain[0]).toBeLessThan(4.08);
    expect(domain[1]).toBeGreaterThan(4.31);
    expect(trendDomain([])).toEqual([0, 5]);
  });

  it("describes the series for screen readers", () => {
    expect(trendDescription(POINTS)).toBe("Genel puan seyri: Eylül 4,08, Ekim 4,12, Kasım 4,20, Aralık 4,31");
    expect(trendDescription([{ label: "Aralık", value: null }])).toBe("Genel puan seyri: Aralık puan yok");
  });
});

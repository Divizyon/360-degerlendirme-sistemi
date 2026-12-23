// Mini alan grafiği (086). Recharts sunucu render'ında SVG çizmiyor ve repoda jsdom yok; bu yüzden hook'suz gövde
// (SprintSparklineBody) doğrudan çağrılıp ürettiği Recharts öğe ağacı incelenir (inventory-progress-charts kalıbı).
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Area, AreaChart, ReferenceLine, XAxis, YAxis, type DotItemDotProps, type XAxisTickContentProps } from "recharts";
import { describe, expect, it } from "vitest";

import {
  SprintSparklineBody,
  sparklineColor,
  sparklineDescription,
  sparklineDomain,
} from "./sprint-sparkline";

type AnyProps = Record<string, unknown> & { children?: ReactNode };

function findAll(node: ReactNode, type: unknown): ReactElement<AnyProps>[] {
  const found: ReactElement<AnyProps>[] = [];
  const visit = (current: ReactNode) => {
    if (Array.isArray(current)) return current.forEach(visit);
    if (!isValidElement<AnyProps>(current)) return;
    if (current.type === type) found.push(current);
    visit(current.props.children);
  };
  visit(node);
  return found;
}

function only(node: ReactNode, type: unknown): ReactElement<AnyProps> {
  const found = findAll(node, type);
  expect(found).toHaveLength(1);
  return found[0];
}

const POINTS = [
  { label: "Eyl", value: 3.98 },
  { label: "Eki", value: 4.02 },
  { label: "Kas", value: 4.05 },
  { label: "Ara", value: 4.19 },
];

function body(overrides: Partial<Parameters<typeof SprintSparklineBody>[0]> = {}) {
  return SprintSparklineBody({ points: POINTS, previousIndex: 2, trend: "up", gradientId: "g1", ...overrides });
}

function drawDot(tree: ReactNode, props: Partial<DotItemDotProps>): string {
  const dot = only(tree, Area).props.dot as (p: DotItemDotProps) => ReactNode;
  return renderToStaticMarkup(<svg>{dot({ cx: 50, cy: 40, ...props } as DotItemDotProps)}</svg>);
}

function drawTick(tree: ReactNode, index: number): string {
  const tick = only(tree, XAxis).props.tick as (p: XAxisTickContentProps) => ReactNode;
  return renderToStaticMarkup(
    <svg>{tick({ x: 10, y: 100, payload: { value: index, index, coordinate: 10 } } as XAxisTickContentProps)}</svg>,
  );
}

describe("SprintSparklineBody", () => {
  it("rising: green line and a gradient fill that fades downwards", () => {
    const tree = body();
    const area = only(tree, Area);
    expect(area.props.stroke).toBe("var(--status-success-fg)");
    expect(area.props.fill).toBe("url(#g1)");
    expect(area.props.type).toBe("linear");

    const svg = renderToStaticMarkup(<svg>{findAll(tree, "defs")[0]}</svg>);
    expect(svg).toContain('id="g1"');
    expect(svg).toMatch(/stop-color:var\(--status-success-fg\);stop-opacity:0\.3/);
    expect(svg).toMatch(/stop-opacity:0"/);
  });

  it("falling: red line", () => {
    expect(only(body({ trend: "down" }), Area).props.stroke).toBe("var(--status-error-fg)");
    expect(sparklineColor("flat")).toBe("var(--text-secondary)");
    expect(sparklineColor("none")).toBe("var(--text-secondary)");
  });

  it("previous point is a hollow circle with its value below; last point is filled with a bold value above", () => {
    const tree = body();
    const previous = drawDot(tree, { index: 2, value: 4.05 });
    expect(previous).toContain('data-spark="previous"');
    expect(previous).toContain("fill:var(--bg-surface)");
    expect(previous).toContain("stroke:var(--status-success-fg)");
    expect(previous).toContain('y="57"');
    expect(previous).toContain("4,05");

    const last = drawDot(tree, { index: 3, value: 4.19 });
    expect(last).toContain('data-spark="last"');
    expect(last).toContain("fill:var(--status-success-fg)");
    expect(last).toContain("font-bold");
    expect(last).toContain('y="30"');
    expect(last).toContain("4,19");

    const other = drawDot(tree, { index: 0, value: 3.98 });
    expect(other).not.toContain("<circle");
    expect(other).not.toContain("3,98");
  });

  it("reads the value of an area dot, which Recharts gives as [base, value]", () => {
    const last = drawDot(body(), { index: 3, value: [3.98, 4.19] as unknown as number });
    expect(last).toContain('data-spark="last"');
    expect(last).toContain("4,19");
  });

  it("draws a dashed horizontal line from the previous point to the last month", () => {
    const line = only(body(), ReferenceLine);
    expect(line.props.segment).toEqual([
      { x: 2, y: 4.05 },
      { x: 3, y: 4.05 },
    ]);
    expect(line.props.strokeDasharray).toBe("3 3");
  });

  it("without a previous period there is no dashed line and no hollow point", () => {
    const tree = body({ points: [{ label: "Ara", value: 4.31 }], previousIndex: null, trend: "none" });
    expect(findAll(tree, ReferenceLine)).toHaveLength(0);
    expect(drawDot(tree, { index: 0, value: 4.31 })).toContain('data-spark="last"');
  });

  it("hides the y axis and zooms it to the column's own range", () => {
    const yAxis = only(body(), YAxis);
    expect(yAxis.props.hide).toBe(true);
    const [low, high] = yAxis.props.domain as [number, number];
    expect(low).toBeGreaterThan(3.5);
    expect(low).toBeLessThan(3.98);
    expect(high).toBeGreaterThan(4.19);
    expect(high).toBeLessThan(4.5);
    expect(only(body(), AreaChart).props.data).toHaveLength(4);
  });

  it("month labels below the chart, the last one bold", () => {
    const tree = body();
    const first = drawTick(tree, 0);
    expect(first).toContain("Eyl");
    expect(first).not.toContain("font-bold");
    const last = drawTick(tree, 3);
    expect(last).toContain("Ara");
    expect(last).toContain("font-bold");
  });
});

describe("sparkline helpers", () => {
  it("sparklineDomain opens a minimum window for equal values and falls back to 0–5", () => {
    const [low, high] = sparklineDomain([4, 4]);
    expect(high - low).toBeGreaterThan(0.1);
    expect(sparklineDomain([])).toEqual([0, 5]);
  });

  it("sparklineDescription reads every month with a decimal comma", () => {
    expect(sparklineDescription([...POINTS.slice(0, 2), { label: "Kas", value: null }])).toBe(
      "Genel puan seyri: Eyl 3,98, Eki 4,02, Kas puan yok",
    );
  });
});

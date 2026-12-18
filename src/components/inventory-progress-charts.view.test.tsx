// Bileşen testleri (PR #189, Codex 016). Recharts sunucu render'ında SVG çizmiyor ve
// repoda jsdom yok; bu yüzden hook içermeyen gövde bileşenleri (GapChartBody,
// ScorePairChartBody) doğrudan çağrılıp ürettikleri Recharts öğe ağacı incelenir.
// Gövdeden düzen kullanımı geri alınırsa (sabit 150 px ad sütunu, ad üstte yok) bu testler kırılır.
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Bar, BarChart, YAxis, type BarShapeProps } from "recharts";
import { describe, expect, it } from "vitest";

import {
  GapChart,
  GapChartBody,
  ScorePairChart,
  ScorePairChartBody,
  gapChartHeight,
  gapChartLayout,
  pairChartHeight,
  pairChartLayout,
} from "./inventory-progress-charts";

type AnyProps = Record<string, unknown> & { children?: ReactNode };

/** Öğe ağacında (bileşenleri çalıştırmadan) türü `type` olan öğeler. */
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

/** Bar'ın `shape` fonksiyonunu sahte bir çubukla çağırıp SVG metnine çevirir. */
function drawShape(bar: ReactElement<AnyProps>, shapeProps: Partial<BarShapeProps>): string {
  const shape = bar.props.shape as (props: BarShapeProps) => ReactElement;
  return renderToStaticMarkup(<svg>{shape(shapeProps as BarShapeProps)}</svg>);
}

const GAP_ROWS = [{ name: "İletişim", gap: 1 }];
const PAIR_ROWS = [{ name: "İletişim", baseline: 2, end: 3 }];
const PHONE = 271;
const DESKTOP = 1000;

describe("GapChartBody", () => {
  it("on a phone hides the name column and draws the section name above the bar", () => {
    const tree = GapChartBody({ rows: GAP_ROWS, label: "Fark", width: PHONE });

    const yAxis = only(tree, YAxis);
    expect(yAxis.props.width).toBe(0);
    expect(yAxis.props.hide).toBe(true);
    expect(only(tree, BarChart).props.margin).toMatchObject({ left: 48, right: 48 });

    const svg = drawShape(only(tree, Bar), { x: 48, y: 40, width: 44, height: 12, payload: GAP_ROWS[0] });
    expect(svg).toContain("İletişim");
    expect(svg).toContain("+1,0 ↑");
  });

  it("on a wide screen keeps today's layout: 150 px name column, no name above", () => {
    const tree = GapChartBody({ rows: GAP_ROWS, label: "Fark", width: DESKTOP });

    const yAxis = only(tree, YAxis);
    expect(yAxis.props.width).toBe(150);
    expect(yAxis.props.hide).toBe(false);
    expect(only(tree, BarChart).props.margin).toMatchObject({ left: 64, right: 64 });

    const svg = drawShape(only(tree, Bar), { x: 600, y: 40, width: 180, height: 12, payload: GAP_ROWS[0] });
    expect(svg).not.toContain("İletişim");
    expect(svg).toContain("+1,0 ↑");
  });

  it("gives Recharts the measured width as its first size and the layout's height", () => {
    const tree = GapChartBody({ rows: GAP_ROWS, label: "Fark", width: PHONE });
    const height = gapChartHeight(1, gapChartLayout(PHONE));
    expect(tree.props).toMatchObject({ initialDimension: { width: PHONE, height }, style: { height } });
  });
});

describe("ScorePairChartBody", () => {
  it("on a phone hides the name column and the baseline bar draws the name above", () => {
    const tree = ScorePairChartBody({ rows: PAIR_ROWS, label: "Puanlar", width: PHONE });

    const yAxis = only(tree, YAxis);
    expect(yAxis.props.width).toBe(0);
    expect(yAxis.props.hide).toBe(true);
    expect(only(tree, BarChart).props.margin).toMatchObject({ left: 4, right: 56 });

    const [baseline, end] = findAll(tree, Bar);
    const shapeProps = { x: 4, y: 40, width: 80, height: 12, payload: { row: PAIR_ROWS[0] } };
    expect(drawShape(baseline, shapeProps)).toContain("İletişim");
    // The name is drawn once per row, by the baseline bar only.
    expect(drawShape(end, shapeProps)).not.toContain("İletişim");
  });

  it("on a wide screen keeps today's layout and the given name column", () => {
    const tree = ScorePairChartBody({ rows: PAIR_ROWS, label: "Puanlar", width: DESKTOP, categoryWidth: 180 });

    const yAxis = only(tree, YAxis);
    expect(yAxis.props.width).toBe(180);
    expect(yAxis.props.hide).toBe(false);
    expect(only(tree, BarChart).props.margin).toMatchObject({ left: 0, right: 56 });

    const [baseline] = findAll(tree, Bar);
    const svg = drawShape(baseline, { x: 180, y: 40, width: 300, height: 12, payload: { row: PAIR_ROWS[0] } });
    expect(svg).not.toContain("İletişim");
  });

  it("gives Recharts the measured width as its first size and the layout's height", () => {
    const tree = ScorePairChartBody({ rows: PAIR_ROWS, label: "Puanlar", width: PHONE });
    const height = pairChartHeight(1, pairChartLayout(PHONE));
    expect(tree.props).toMatchObject({ initialDimension: { width: PHONE, height }, style: { height } });
  });
});

describe("before the width is measured (server render)", () => {
  it("GapChart draws no chart, only an empty placeholder of the wide layout's height", () => {
    const html = renderToStaticMarkup(<GapChart rows={GAP_ROWS} label="Fark" />);
    expect(html).not.toContain("recharts");
    expect(html).not.toContain('role="img"');
    expect(html).toContain(`height:${gapChartHeight(1, gapChartLayout(null))}px`);
  });

  it("ScorePairChart draws no chart, only an empty placeholder of the wide layout's height", () => {
    const html = renderToStaticMarkup(<ScorePairChart rows={PAIR_ROWS} label="Puanlar" />);
    expect(html).not.toContain("recharts");
    expect(html).toContain(`height:${pairChartHeight(1, pairChartLayout(null))}px`);
  });
});

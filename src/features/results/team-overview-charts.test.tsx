import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { RING_COLOR_SCOPE, RING_COLORS, RING_FILL_MS, RING_STAGGER_MS, TeamTasksChart, teamRings } from "./team-overview-charts";
import type { TeamBar } from "./team-overview-data";

const bar = (name: string, completed: number, assigned: number): TeamBar => ({
  name,
  completed,
  remaining: assigned - completed,
  percent: assigned === 0 ? null : Math.round((completed / assigned) * 100),
});
const BARS = [bar("Divizyon Günlüğü", 396, 630), bar("Marketplace", 281, 405), bar("Program İzleme", 524, 630), bar("360° Değerlendirme", 414, 450)];

describe("Ekiplerin görevleri: iç içe halkalar (Efe 23 Ara)", () => {
  it("puts the highest rate outermost, steps inwards, one theme colour per ring", () => {
    const rings = teamRings(BARS);
    expect(rings.map((ring) => `${ring.name} %${ring.percent}`)).toEqual([
      "360° Değerlendirme %92",
      "Program İzleme %83",
      "Marketplace %69",
      "Divizyon Günlüğü %63",
    ]);
    expect(rings.map((ring) => ring.length)).toEqual([92, 83, 69, 63]);
    for (let i = 1; i < rings.length; i += 1) {
      expect(rings[i].radius).toBeLessThan(rings[i - 1].radius - rings[i].thickness);
    }
    expect(rings.map((ring) => ring.color)).toEqual([
      "var(--accent-default)",
      "var(--status-info-fg)",
      "var(--status-success-fg)",
      "var(--status-error-fg)",
    ]);
    expect(new Set(RING_COLORS).size).toBe(RING_COLORS.length);
    expect(rings.map((ring) => ring.delayMs)).toEqual([0, 1, 2, 3].map((i) => i * RING_STAGGER_MS));
  });

  it("thins the rings for many teams and keeps them inside the chart", () => {
    const many = teamRings(Array.from({ length: 8 }, (_, i) => bar(`Ekip ${i + 1}`, i, 8)));
    const one = teamRings([bar("Tek", 1, 2)]);
    expect(many[0].thickness).toBeLessThan(one[0].thickness);
    expect(many.at(-1)!.radius - many.at(-1)!.thickness / 2).toBeGreaterThan(0);
    // Nine teams: the ninth repeats the first colour.
    expect(teamRings(Array.from({ length: 9 }, (_, i) => bar(`E${i}`, 9 - i, 10)))[8].color).toBe(RING_COLORS[0]);
    // A team without tasks has an empty ring and a dash.
    expect(teamRings([bar("Boş", 0, 0)])[0]).toMatchObject({ percent: null, length: 0 });
  });

  it("draws the rate on the track, the label at the ring start, names and counts in the legend", () => {
    const html = renderToStaticMarkup(<TeamTasksChart bars={BARS} />);
    expect(html).toMatch(/stroke-dasharray="92 100"[^>]*class="dark overview-ring"[^>]*style="animation-delay:0ms"/);
    expect(html).toContain("%63</text>");
    expect(html).toContain(`animation-delay:${RING_FILL_MS + 3 * RING_STAGGER_MS}ms`);
    expect(html).toContain("<title>Divizyon Günlüğü: 396/630 görev</title>");
    expect(html).toContain("aria-label=\"Ekiplerin tamamlanma oranı: 360° Değerlendirme %92, 414/450;");
    expect(html).toContain(">396/630</span>");
    // Legend swatch in the ring's colour; the track stays neutral.
    expect(html).toContain('style="background:var(--status-error-fg)"');
    expect(html).toContain('stroke="var(--bg-muted)"');
    // Only theme tokens.
    expect(html).not.toMatch(/#[0-9a-f]{3,6}/i);
    expect(renderToStaticMarkup(<TeamTasksChart bars={[]} />)).toContain("Bu seçimde ekip yok.");
  });

  it("colours the arcs and legend squares with the dark theme's tokens in both themes; track and texts keep the page theme", () => {
    const html = renderToStaticMarkup(<TeamTasksChart bars={BARS} />);
    expect(RING_COLOR_SCOPE).toBe("dark");
    const arcs = html.match(/<path[^>]*data-ring=""[^>]*>/g) ?? [];
    expect(arcs.length).toBeGreaterThan(0);
    for (const arc of arcs) expect(arc).toMatch(/class="dark overview-ring"/);
    // The track has no dark scope (light theme's own --bg-muted).
    const tracks = (html.match(/<path[^>]*>/g) ?? []).filter((p) => p.includes('stroke="var(--bg-muted)"'));
    expect(tracks.length).toBeGreaterThan(0);
    for (const track of tracks) expect(track).not.toContain("dark");
    expect(html).not.toMatch(/<text[^>]*class="[^"]*\bdark\b/);
    expect(html.match(/<span class="dark size-3 shrink-0 rounded-sm"/g)).toHaveLength(BARS.length);
    expect(html).not.toMatch(/<li[^>]*class="[^"]*\bdark\b/);
  });

  it("has slower keyframes (~1500ms) and no animation with prefers-reduced-motion", () => {
    const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");
    expect(css).toContain("@keyframes overview-ring");
    expect(css).toMatch(/\.overview-ring\s*\{[^}]*overview-ring 1500ms/);
    expect(css).toMatch(/\.overview-area-rise \.recharts-area\s*\{[^}]*1500ms/);
    expect(css).not.toContain("overview-bar-rise");
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.overview-area-rise \.recharts-area,\s*\.overview-ring,\s*\.overview-ring-label,[\s\S]*?animation: none !important;/,
    );
  });
});

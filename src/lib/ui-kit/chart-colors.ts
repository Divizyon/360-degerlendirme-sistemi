// Chart colours of the whole project (Efe, 23 Ara: "grafiklerde kullanılan renkler aynı olsun"): the same
// category has the same colour on every screen. Only existing globals.css tokens; no "use client", so
// server and client components can both read it. Rules: docs/design/design-rules.md §7.
import type { RaterType } from "@/lib/rater-types";

/** Who evaluated whom. Fixed by design-rules §7 (PO: mentor is always blue; peer is --chart-peer, which is --type-peer); the reverse relation is a lighter shade. */
export const RATER_COLORS = {
  self: "var(--chart-self)",
  teammate: "var(--chart-peer)",
  mentor: "var(--chart-mentor)",
  member_to_mentor: "color-mix(in srgb, var(--chart-mentor) 50%, var(--bg-page))",
  program_team: "var(--chart-lead)",
  member_to_program_team: "color-mix(in srgb, var(--chart-lead) 50%, var(--bg-page))",
} as const satisfies Record<RaterType, string>;

/**
 * Categories without a fixed colour of their own (teams, competencies, sprints), in order; close tones
 * sit far apart and a longer list starts again. Each is visible (>= 2.2:1) on the cream and the dark
 * card in its dark theme value, so filled shapes use them inside SERIES_COLOR_SCOPE.
 * Not --status-warning-fg or --chart-self (the accent in .dark).
 */
export const SERIES_COLORS = [
  "var(--accent-default)",
  "var(--status-info-fg)",
  "var(--status-success-fg)",
  "var(--status-error-fg)",
  "var(--type-technical)",
  "var(--type-peer)",
  "var(--chart-lead)",
  "var(--type-self)",
] as const;

/**
 * A team keeps its colour on every chart, sprint and order: the colour comes from the team's id. Two
 * shown teams that would share one (more than eight teams) are told apart: the later id takes a free one.
 */
export function teamColors(teamIds: readonly (number | null)[]): Map<number | null, string> {
  const colors = new Map<number | null, string>();
  const used = new Set<string>();
  for (const id of [...new Set(teamIds)].sort((a, b) => (a ?? Infinity) - (b ?? Infinity))) {
    const own = SERIES_COLORS[Math.max(0, (id ?? 7) - 1) % SERIES_COLORS.length];
    const color = used.has(own) ? (SERIES_COLORS.find((candidate) => !used.has(candidate)) ?? own) : own;
    used.add(color);
    colors.set(id, color);
  }
  return colors;
}

/** Class for the coloured shapes and legend marks only: the dark theme's softer tones in both themes. */
export const SERIES_COLOR_SCOPE = "dark";

/**
 * Two periods, sprints, teams or people side by side: first (older) and second. They are not evaluator
 * types, so RATER_COLORS are not used. The amber is darkened to stay readable (3:1) on both themes' cards.
 */
export const COMPARE_COLORS = {
  first: "color-mix(in srgb, var(--accent-default) 75%, black)",
  second: "var(--type-progress)",
} as const;

/** Change of a score over time; always together with a sign or an arrow. */
export const DELTA_COLORS = {
  up: "var(--status-success-fg)",
  down: "var(--status-error-fg)",
  same: "var(--text-secondary)",
} as const;

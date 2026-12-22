import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { buildFeedbackScope, type FeedbackScopePeriod } from "./feedback-scope";
import { FeedbackTopBar } from "./feedback-top-bar";

const FALL_25 = { id: 9, name: "Güz 2025", startsOn: "2025-09-15" };
const FALL_26 = { id: 11, name: "Güz 2026", startsOn: "2026-09-14" };
const S1 = { id: 12, name: "Sprint 1", startsOn: "2025-10-06" };
const S2 = { id: 13, name: "Sprint 2", startsOn: "2025-11-10" };
const S26 = { id: 16, name: "Sprint 1", startsOn: "2026-12-07" };
const ALFA = { id: 1, name: "Alfa" };
const BETA = { id: 2, name: "Beta" };
const p = (id: string, iteration: typeof S1, sprint: typeof S1, team: typeof ALFA, round = 1): FeedbackScopePeriod => ({
  id, iteration, sprint, team, round,
});
const periods = [
  p("s1-a", FALL_25, S1, ALFA),
  p("s1-b", FALL_25, S1, BETA),
  p("s2-b", FALL_25, S2, BETA),
  p("s2-a", FALL_25, S2, ALFA),
  p("new", FALL_26, S26, ALFA),
];

describe("buildFeedbackScope", () => {
  it("offers only the sprints of the period and the teams of the sprint, newest first", () => {
    const scope = buildFeedbackScope(periods, "s1-b");
    expect(scope?.iteration.options.map((o) => o.label)).toEqual(["Güz 2026", "Güz 2025"]);
    expect(scope?.sprint.options.map((o) => [o.label, o.description])).toEqual([
      ["Sprint 2", "10 Kas"],
      ["Sprint 1", "6 Eki"],
    ]);
    expect(scope?.team.options.map((o) => o.label)).toEqual(["Tüm ekipler", "Alfa", "Beta"]);
    expect(scope?.team.selectedId).toBe("s1-b");
    expect(scope?.sprintPeriodIds).toEqual(["s1-a", "s1-b"]);
  });

  it("keeps the team when the period or sprint changes, else opens the whole sprint", () => {
    const beta = buildFeedbackScope(periods, "s1-b");
    expect(beta?.sprint.options.map((o) => o.periodId)).toEqual(["s2-b", "s1-b"]);
    expect(beta?.iteration.options.map((o) => o.periodId)).toEqual(["new", "s1-b"]);
    expect(beta?.sprint.options.map((o) => o.allTeams)).toEqual([false, false]);
    expect(beta?.iteration.options.map((o) => o.allTeams)).toEqual([true, false]);
    // From another period: its newest sprint.
    expect(buildFeedbackScope(periods, "new")?.iteration.options.at(-1)?.periodId).toBe("s2-a");
  });

  it("stays on Tüm ekipler while the period or sprint changes", () => {
    const all = buildFeedbackScope(periods, "s1-a", true);
    expect(all?.team.selectedId).toBe("tum");
    expect([...(all?.iteration.options ?? []), ...(all?.sprint.options ?? [])].every((o) => o.allTeams)).toBe(true);
    const html = renderToStaticMarkup(<FeedbackTopBar current="gelen" scope={all} />);
    expect(html).toContain('href="/geri-bildirimler?donem=s1-a&amp;ekip=tum"');
    expect(html).toContain('href="/geri-bildirimler?donem=s1-b"');
  });

  it("tells two evaluations of one team apart and ignores an unknown choice", () => {
    const twice = buildFeedbackScope([p("a", FALL_25, S1, ALFA), p("a2", FALL_25, S1, ALFA, 2)], "a2");
    expect(twice?.team.options.map((o) => o.label)).toEqual(["Tüm ekipler", "Alfa · 1. değerlendirme", "Alfa · 2. değerlendirme"]);
    expect(buildFeedbackScope(periods, "x")).toBeNull();
  });
});

describe("FeedbackTopBar", () => {
  it("keeps the current view in the links", () => {
    const scope = buildFeedbackScope(periods, "s1-b");
    const received = renderToStaticMarkup(<FeedbackTopBar current="gelen" scope={scope} />);
    for (const label of ["Dönem", "Sprint", "Ekip"]) expect(received).toContain(`>${label}</span>`);
    expect(received).toContain('href="/geri-bildirimler?donem=s2-b"');
    const given = renderToStaticMarkup(<FeedbackTopBar current="verilen" scope={scope} />);
    expect(given).toContain('href="/geri-bildirimler?gorunum=verilen&amp;degerlendirme=s2-b"');
    expect(renderToStaticMarkup(<FeedbackTopBar current="gelen" scope={null} />)).not.toContain(">Ekip</span>");
  });
});

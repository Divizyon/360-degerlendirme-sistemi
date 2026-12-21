import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import type { OverallCompletionData } from "./completion";
import { loadIterationCompletion, type RawScopedPeriodRow } from "./iteration-completion";
import { OverallCompletionView } from "./overall-completion-view";
import { findTeamDetail, teamDetailPath } from "./team-detail";
import { TeamOverviewView } from "./team-overview-view";

const FALL = { id: 8, name: "Güz 2026 Dönemi", startsOn: "2026-09-01", endsOn: "2027-01-31" };
const SPRING = { id: 9, name: "Bahar 2027 Dönemi", startsOn: "2027-02-15", endsOn: "2027-06-30" };

const PERIODS: RawScopedPeriodRow[] = [
  { id: "sprint", iterationId: 8, status: "active", startsAt: "2026-12-10T09:00:00Z", endsAt: "2026-12-28T18:00:00Z" },
  { id: "old", iterationId: 8, status: "closed", startsAt: "2026-11-10T09:00:00Z", endsAt: "2026-11-28T18:00:00Z" },
];

async function load(requested: string): Promise<OverallCompletionData> {
  const result = await loadIterationCompletion(requested, {
    authorize: async () => ({ ok: true }),
    fetchIterations: async () => [FALL, SPRING],
    fetchPeriods: async () => PERIODS,
    fetchPeriodCompletionSnapshot: async (periodId) => ({
      assignments:
        periodId === "sprint"
          ? [
              { raterId: "u1", raterTeamId: 1, raterType: "self", status: "pending" },
              { raterId: "u2", raterTeamId: 1, raterType: "self", status: "completed" },
            ]
          : [{ raterId: "u1", raterTeamId: 1, raterType: "teammate", status: "completed" }],
      teamNamesById: new Map([[1, "Marketplace"]]),
      userNamesById: new Map([
        ["u1", "Ayşe Yılmaz"],
        ["u2", "Can Demir"],
      ]),
    }),
    now: () => new Date("2026-12-20T09:00:00Z"),
  });
  if (!result.ok) throw new Error(result.message);
  return result.data;
}

describe("program period select (049 EK 1)", () => {
  it("Genel bakış lists program periods and sums their evaluations", async () => {
    const html = renderToStaticMarkup(<TeamOverviewView data={await load("8")} />);
    expect(html).toContain('<option value="9">Bahar 2027 Dönemi (Açık)</option>');
    expect(html).toMatch(/<option value="8" selected="">Güz 2026 Dönemi \(Açık\)<\/option>/);
    expect(html).not.toContain("Sprint 3");
    // 3 tasks from two evaluations; the team card keeps the program period in its link.
    expect(html).toContain("2/3 görev");
    expect(html).toContain('href="/ilerleme/ekip/1?donem=8"');
    expect(html).toContain("2 katılımcı");
  });

  it("Genel bakış: a program period without evaluations shows the empty state and the select", async () => {
    const html = renderToStaticMarkup(<TeamOverviewView data={await load("9")} />);
    expect(html).toContain("Bu dönemde henüz değerlendirme yok.");
    expect(html).toContain('id="overview-period-select"');
  });

  it("İlerleme: buttons for the program periods; the period-wide reminder", async () => {
    const html = renderToStaticMarkup(<OverallCompletionView data={await load("8")} />);
    expect(html).toContain("Güz 2026 Dönemi");
    expect(html).toContain("Bahar 2027 Dönemi");
    // Efe (21 Ara): no per-person reminder list (the Bekleyenler card left).
    expect(html).not.toContain("için hatırlatma gönder");
    expect(html).toContain("Hepsine hatırlat");
  });

  it("İlerleme: a program period without evaluations shows the empty state", async () => {
    const html = renderToStaticMarkup(<OverallCompletionView data={await load("9")} />);
    expect(html).toContain("Bu dönemde henüz değerlendirme yok.");
    expect(html).toContain('aria-pressed="true"');
  });

  it("team detail links to the program period's evaluations", async () => {
    const detail = findTeamDetail(await load("8"), "1");
    expect(detail?.assignmentsLink).toEqual({
      href: "/donemler?donem=8",
      label: "Program döneminin değerlendirmeleri",
    });
    expect(teamDetailPath("1", "8")).toBe("/ilerleme/ekip/1?donem=8");
  });
});

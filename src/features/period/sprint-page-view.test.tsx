import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/donemler/sprint/3",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("./actions", () => ({}));

import type { PeriodListItem } from "./load-period-list";
import { buildSquadCards } from "./period-groups";
import { buildOverviewRows } from "./period-overview-table";
import { SprintPageView } from "./sprint-page-view";

function item(overrides: Partial<PeriodListItem>): PeriodListItem {
  return {
    id: "p",
    sprintId: 3,
    sprintName: "Sprint 3",
    teamName: "Squad",
    teamId: 1,
    startsAt: "2026-12-21T06:00:00Z",
    endsAt: "2026-12-25T20:59:00Z",
    originalEndsAt: "2026-12-25T20:59:00Z",
    source: "system",
    status: "active",
    ...overrides,
  };
}

const periods = [
  item({ id: "s3-gunluk", teamId: 1, teamName: "Divizyon Günlüğü" }),
  item({ id: "s3-360", teamId: 2, teamName: "360° Değerlendirme" }),
  item({ id: "s3-market", teamId: 3, teamName: "Marketplace" }),
  item({ id: "s3-pi", teamId: 4, teamName: "Program İzleme", status: "draft" }),
];
const participation = Object.fromEntries(
  periods.map((period, index) => [
    period.id,
    { assigned: 10, completed: 5, participantIds: Array.from({ length: 11 + index }, (_, n) => `${period.id}-${n}`) },
  ]),
);
const sprints = [{ id: 3, name: "Sprint 3", startsOn: "2026-12-21", endsOn: "2026-12-25" }];

function render(canManage = true) {
  return renderToStaticMarkup(
    <SprintPageView
      sprint={{ id: 3, name: "Sprint 3" }}
      iteration={{ id: 7, name: "Güz 2026 Dönemi" }}
      row={buildOverviewRows(periods, sprints, 7, participation)[0] ?? null}
      cards={buildSquadCards(periods, 3, participation)}
      canManage={canManage}
    />,
  );
}

describe("SprintPageView", () => {
  it("shows the back link, sprint heading, subtitle and status", () => {
    const html = render();
    expect(html).toMatch(/href="\/donemler\?donem=7"[^>]*>.*Değerlendirme dönemleri<\/a>/);
    expect(html).toContain("<h1>Sprint 3</h1>");
    // The draft squad period (Program İzleme, 14 people) is not counted (Efe, 21 Ara): 11 + 12 + 13.
    expect(html).toContain("Güz 2026 Dönemi · 21–25 Ara · 4 squad · 36 kişi");
    expect(html).toMatch(/rounded-full[^"]*">Açık</);
  });

  it("shows the four squad cards with Sprinti yönet", () => {
    const html = render();
    for (const code of ["SPR-01", "SPR-02", "SPR-03", "SPR-04"]) expect(html).toContain(code);
    expect(html.match(/>Sprinti yönet<\/a>/g)).toHaveLength(4);
    expect(html).toContain('href="/donemler/s3-gunluk"');
  });

  it("hides Sprinti yönet without the permission", () => {
    expect(render(false)).not.toContain("Sprinti yönet");
  });
});

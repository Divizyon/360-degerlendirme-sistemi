import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/donemler",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("./actions", () => ({}));

import type { PeriodList as PeriodListData, PeriodListItem } from "./load-period-list";
import { averageParticipationPercent, PeriodList, searchPeriods } from "./period-list";

// 18 Dec 2026, 10:00 in Turkey.
const NOW = new Date("2026-12-18T07:00:00Z");

function item(overrides: Partial<PeriodListItem>): PeriodListItem {
  return {
    id: "p",
    sprintName: "Sprint 3",
    teamName: "Çınar",
    teamId: 11,
    startsAt: "2026-12-14T07:00:00Z",
    endsAt: "2026-12-21T15:00:00Z",
    originalEndsAt: "2026-12-21T15:00:00Z",
    source: "system",
    status: "active",
    ...overrides,
  };
}

function data(periods: PeriodListItem[], overrides: Partial<PeriodListData> = {}): PeriodListData {
  return {
    periods,
    appliedFilters: {},
    sprints: [{ id: "3", name: "Sprint 3" }],
    teams: [{ id: "11", name: "Çınar" }],
    canUpdatePeriods: false,
    canClosePeriods: false,
    ...overrides,
  };
}

const PERIODS = [
  item({ id: "active-1" }),
  item({ id: "draft-1", status: "draft", sprintName: "Sprint 4", startsAt: "2026-12-22T07:00:00Z", endsAt: "2026-12-29T15:00:00Z" }),
  item({ id: "closed-1", status: "closed", sprintName: "Sprint 2", startsAt: "2026-12-01T07:00:00Z", endsAt: "2026-12-08T15:00:00Z" }),
];

describe("averageParticipationPercent", () => {
  it("averages open and closed periods with tasks", () => {
    expect(
      averageParticipationPercent(PERIODS, {
        "active-1": { assigned: 4, completed: 2 },
        "closed-1": { assigned: 2, completed: 2 },
        "draft-1": { assigned: 5, completed: 0 },
      }),
    ).toBe(75);
    expect(averageParticipationPercent(PERIODS, undefined)).toBeNull();
    expect(averageParticipationPercent(PERIODS, {})).toBeNull();
  });
});

describe("PeriodList (prototype Dönemler layout)", () => {
  it("shows KPI cards counted over every status", () => {
    const html = renderToStaticMarkup(<PeriodList {...data(PERIODS)} now={NOW} />);

    expect(html).toContain('aria-label="Dönem özeti"');
    expect(html).toMatch(/>Aktif dönem<\/dt><dd[^>]*>1<\/dd>/);
    expect(html).toMatch(/>Taslak<\/dt><dd[^>]*>1<\/dd>/);
    // active ends 21 Dec, closed ends 8 Dec; the draft does not count.
    expect(html).toMatch(/>Bu ay biten<\/dt><dd[^>]*>2<\/dd>/);
    expect(html).toContain("Aralık 2026");
    expect(html).toMatch(/>Ortalama katılım<\/dt><dd[^>]*>—<\/dd>/);
  });

  it("filters the table by the status pill but keeps all counts on the pills", () => {
    const html = renderToStaticMarkup(
      <PeriodList {...data(PERIODS, { appliedFilters: { teamId: 11 } })} statusFilter="draft" now={NOW} />,
    );

    expect(html).toContain("Sprint 4");
    expect(html).not.toContain("Sprint 2 döneminin");
    expect(html).toMatch(/<a aria-current="page"[^>]*href="\/donemler\?team=11&amp;status=draft"/);
    expect(html).toContain('href="/donemler?team=11"');
    expect(html).toContain('<input type="hidden" name="status" value="draft"/>');
    // The KPI cards still count the active period.
    expect(html).toMatch(/>Aktif dönem<\/dt><dd[^>]*>1<\/dd>/);
  });

  it("draws the two-week timeline with periods that overlap it", () => {
    const html = renderToStaticMarkup(<PeriodList {...data(PERIODS)} now={NOW} />);

    expect(html).toContain("12 – 25 Aralık 2026");
    expect(html).toContain("grid-column:4 / 12"); // active: 14–21 Dec
    expect(html).toContain("grid-column:12 / 16"); // draft: 22 Dec – clipped at 25 Dec
    expect(html).not.toContain("Sprint 2 <span"); // closed on 8 Dec, outside the window
  });

  it("keeps frequent links in the row and moves the others to the ⋯ menu", () => {
    const html = renderToStaticMarkup(<PeriodList {...data([item({ id: "a" })])} now={NOW} />);

    expect(html).toContain('aria-label="Sprint 3 – Çınar döneminin soruları"');
    expect(html).toContain('aria-label="Sprint 3 – Çınar döneminin atamaları"');
    expect(html).toContain('aria-label="Sprint 3 – Çınar döneminin diğer işlemleri"');
    // The menu popup is closed, so its links are not in the page yet.
    expect(html).not.toContain("döneminin puanlama ayarları");
  });

  it("moves Sil of a draft into the ⋯ menu (no delete button in the row)", () => {
    const html = renderToStaticMarkup(
      <PeriodList {...data([item({ id: "d", status: "draft" })])} now={NOW} />,
    );

    expect(html).toContain('aria-label="Sprint 3 – Çınar döneminin diğer işlemleri"');
    // Menu and dialog are closed, so neither the menu item nor a row button is rendered.
    expect(html).not.toContain("dönemini sil");
    expect(html).not.toContain(">Sil<");
  });

  it("still shows the empty message when there are no periods at all", () => {
    const html = renderToStaticMarkup(<PeriodList {...data([])} now={NOW} />);
    expect(html).toContain("Henüz değerlendirme dönemi yok");
    expect(html).not.toContain("Dönem özeti");
  });

  it("shows the no-match message when the status pill leaves nothing", () => {
    const html = renderToStaticMarkup(
      <PeriodList {...data([item({ id: "a" })])} statusFilter="published" now={NOW} />,
    );
    expect(html).toContain("Bu filtrelere uygun dönem yok.");
  });
});

describe("search and Yayımla (tur 3)", () => {
  it("searches sprint and team names, Turkish case-insensitive", () => {
    expect(searchPeriods(PERIODS, "sprint 4").map((p) => p.id)).toEqual(["draft-1"]);
    expect(searchPeriods(PERIODS, "ÇINAR")).toHaveLength(3);
    expect(searchPeriods(PERIODS, "  ")).toHaveLength(3);
  });

  it("filters the table by q and offers Yayımla on drafts", () => {
    const html = renderToStaticMarkup(<PeriodList {...data(PERIODS)} query="sprint 4" now={NOW} />);
    expect(html).toContain('placeholder="Sprint ya da ekip ara…"');
    expect(html).toContain('value="sprint 4"');
    expect(html).toContain(">Yayımla</a>");
    expect(html).not.toContain("Sprint 3 – Çınar döneminin soruları");
  });
});

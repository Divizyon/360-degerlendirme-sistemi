import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PeriodRowMenuLink } from "./period-row-menu";

const capturedMenus: (readonly PeriodRowMenuLink[])[] = [];

vi.mock("next/navigation", () => ({
  usePathname: () => "/donemler",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("./actions", () => ({}));
vi.mock("./period-row-menu", () => ({
  PeriodRowMenu: ({ links }: { links: readonly PeriodRowMenuLink[] }) => {
    capturedMenus.push(links);
    return null;
  },
}));

import type { PeriodList as PeriodListData, PeriodListItem } from "./load-period-list";
import { PeriodList } from "./period-list";

const NOW = new Date("2026-12-18T07:00:00Z");

function item(overrides: Partial<PeriodListItem>): PeriodListItem {
  return {
    id: "p-1",
    sprintId: 3,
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

function data(periods: PeriodListItem[]): PeriodListData {
  return {
    periods,
    appliedFilters: {},
    sprints: [{ id: "3", name: "Sprint 3" }],
    teams: [{ id: "11", name: "Çınar" }],
    canUpdatePeriods: false,
    canClosePeriods: false,
  };
}

describe("PeriodList scoring settings menu link", () => {
  beforeEach(() => {
    capturedMenus.length = 0;
  });

  it("passes a single Puanlama ayarları link for a system period", () => {
    renderToStaticMarkup(<PeriodList {...data([item({ id: "p-1" })])} now={NOW} />);

    expect(capturedMenus).toHaveLength(1);
    const links = capturedMenus[0];
    expect(links).toContainEqual({
      href: "/donemler/p-1/puanlama-ayarlari",
      label: "Puanlama ayarları",
      ariaLabel: "Sprint 3 – Çınar döneminin puanlama ayarları",
    });
    expect(links.some((link) => link.href === "/donemler/p-1/puanlama")).toBe(false);
    expect(links.some((link) => link.href === "/donemler/p-1/agirliklar")).toBe(false);
    expect(links.some((link) => link.href === "/donemler/p-1/seviyeler")).toBe(false);
  });

  it("omits Puanlama ayarları for an inventory period", () => {
    renderToStaticMarkup(
      <PeriodList {...data([item({ id: "p-inv", source: "baseline_inventory" })])} now={NOW} />,
    );

    expect(capturedMenus).toHaveLength(1);
    expect(capturedMenus[0].some((link) => link.href.includes("/puanlama-ayarlari"))).toBe(false);
  });
});

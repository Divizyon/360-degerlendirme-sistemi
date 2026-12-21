import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/donemler",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("./actions", () => ({}));

import { Dialog } from "@/components/ui/dialog";

import {
  ClosePeriodButton,
  ClosePeriodDialogContent,
  ClosePeriodOutcome,
} from "./close-period-button";
import type { PeriodList as PeriodListData, PeriodListItem } from "./load-period-list";
import { averageParticipationPercent, PeriodList, searchPeriods } from "./period-list";
import { CLOSE_MESSAGES } from "./period-messages";
import {
  INITIAL_ROW_MENU_STATE,
  nextRowMenuState,
  PeriodRowMenu,
  PeriodRowMenuContent,
} from "./period-row-menu";

// 18 Dec 2026, 10:00 in Turkey.
const NOW = new Date("2026-12-18T07:00:00Z");

function item(overrides: Partial<PeriodListItem>): PeriodListItem {
  return {
    id: "p",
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
  item({ id: "active-1", sprintId: 3 }),
  item({ id: "draft-1", status: "draft", sprintId: 4, sprintName: "Sprint 4", startsAt: "2026-12-22T07:00:00Z", endsAt: "2026-12-29T15:00:00Z" }),
  item({ id: "closed-1", status: "closed", sprintId: 2, sprintName: "Sprint 2", startsAt: "2026-12-01T07:00:00Z", endsAt: "2026-12-08T15:00:00Z" }),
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

describe("Dönemi kapat inside ⋯ menu and single-line actions", () => {
  const menuLinks = [
    { href: "/donemler/a/puanlama-ayarlari", label: "Puanlama ayarları", ariaLabel: "Sprint 3 – Çınar döneminin puanlama ayarları" },
    { href: "/donemler/a/duzenle", label: "Düzenle", ariaLabel: "Sprint 3 – Çınar dönemini düzenle" },
  ];

  it("removes Dönemi kapat from the row and keeps the other action buttons on a single line", () => {
    const html = renderToStaticMarkup(
      <PeriodList
        {...data([item({ id: "a", status: "active" })], {
          canUpdatePeriods: true,
          canClosePeriods: true,
        })}
        now={NOW}
      />,
    );

    expect(html).toContain('aria-label="Sprint 3 – Çınar döneminin soruları"');
    expect(html).toContain('aria-label="Sprint 3 – Çınar döneminin atamaları"');
    expect(html).toContain('aria-label="Sprint 3 – Çınar döneminin süresini uzat"');
    expect(html).toContain('aria-label="Sprint 3 – Çınar döneminin diğer işlemleri"');
    expect(html).not.toContain("Dönemi kapat");
    expect(html).not.toContain("dönemini kapat");

    expect(html).toContain("overflow-hidden rounded-[var(--radius-card)]");
    expect(html).toContain("flex-nowrap items-center justify-end gap-2");
    expect(html).not.toContain("flex-wrap items-start justify-end gap-2");
    expect(html).toContain("w-96 min-w-96 text-right");
    expect(html).toContain("whitespace-nowrap text-[var(--text-secondary)]");
  });

  it("shows Dönemi kapat in the menu after links (with divider) and before Sil", () => {
    const html = renderToStaticMarkup(
      <PeriodRowMenuContent
        links={menuLinks}
        triggerLabel="Sprint 3 – Çınar döneminin diğer işlemleri"
        closePeriod={{
          periodId: "a",
          periodNameAccusative: "Sprint 3 – Çınar dönemini",
          isClosable: true,
          source: "peer_import",
        }}
        deletePeriod={{
          periodId: "a",
          periodName: "Sprint 3 – Çınar dönemi",
          periodNameAccusative: "Sprint 3 – Çınar dönemini",
        }}
      />,
    );

    expect(html).toContain('aria-label="Sprint 3 – Çınar dönemini kapat"');
    expect(html).toContain("<hr ");
    const editIdx = html.indexOf("Düzenle");
    const hrIdx = html.indexOf("<hr ");
    const closeIdx = html.indexOf("Dönemi kapat");
    const deleteIdx = html.indexOf('aria-label="Sprint 3 – Çınar dönemini sil"');
    expect(editIdx).toBeGreaterThan(-1);
    expect(hrIdx).toBeGreaterThan(editIdx);
    expect(closeIdx).toBeGreaterThan(hrIdx);
    expect(deleteIdx).toBeGreaterThan(closeIdx);
  });

  it("keeps the close confirmation dialog open when the menu closes", () => {
    const opened = nextRowMenuState(INITIAL_ROW_MENU_STATE, { type: "setMenuOpen", open: true });
    expect(opened).toEqual({ menuOpen: true, closeOpen: false, deleteOpen: false });

    const selected = nextRowMenuState(opened, { type: "selectClose" });
    expect(selected).toEqual({ menuOpen: false, closeOpen: true, deleteOpen: false });

    // Closing the popover again must not dismiss the confirmation dialog.
    const menuClosedAgain = nextRowMenuState(selected, { type: "setMenuOpen", open: false });
    expect(menuClosedAgain).toEqual({ menuOpen: false, closeOpen: true, deleteOpen: false });

    const dialogClosed = nextRowMenuState(menuClosedAgain, { type: "setCloseOpen", open: false });
    expect(dialogClosed).toEqual({ menuOpen: false, closeOpen: false, deleteOpen: false });

    // In controlled mode ClosePeriodButton does not render a trigger button.
    const triggerHtml = renderToStaticMarkup(
      <ClosePeriodButton
        periodId="a"
        periodNameAccusative="Sprint 3 – Çınar dönemini"
        isClosable
        source="system"
        open={false}
        onOpenChange={vi.fn()}
      />,
    );
    expect(triggerHtml).toBe("");

    // Dialog content keeps confirm text, Vazgeç before Kapat, and error message.
    const dialogHtml = renderToStaticMarkup(
      <Dialog open>
        <ClosePeriodDialogContent
          source="system"
          isImport={false}
          summary={{ total: 2, byRaterType: [{ raterType: "teammate", count: 2 }] }}
          isLoadingSummary={false}
          error="Kapatma hatası"
          isClosing={false}
          onCancel={vi.fn()}
          onConfirm={vi.fn()}
        />
      </Dialog>,
    );
    expect(dialogHtml).toContain("Dönemi kapat");
    expect(dialogHtml).toContain(CLOSE_MESSAGES.confirm);
    expect(dialogHtml).toContain("Kapatma hatası");
    expect(dialogHtml.indexOf("Vazgeç")).toBeLessThan(dialogHtml.indexOf(">Kapat<"));
  });

  it("renders success and warning outcome messages for closed periods", () => {
    const successHtml = renderToStaticMarkup(
      <ClosePeriodOutcome outcome={{ kind: "success", text: "Dönem kapatıldı. Sonuçlar hesaplandı.", steps: [] }} />,
    );
    expect(successHtml).toContain('role="status"');
    expect(successHtml).toContain('data-variant="success"');
    expect(successHtml).toContain("Dönem kapatıldı. Sonuçlar hesaplandı.");

    const warningHtml = renderToStaticMarkup(
      <ClosePeriodOutcome
        outcome={{ kind: "warning", text: CLOSE_MESSAGES.stepsLeft, steps: ["Sonuçlar hesaplanamadı."] }}
      />,
    );
    expect(warningHtml).toContain('data-variant="warning"');
    expect(warningHtml).toContain(CLOSE_MESSAGES.stepsLeft);
    expect(warningHtml).toContain("<li>Sonuçlar hesaplanamadı.</li>");
  });

  it("hides Dönemi kapat for non-closable periods and unauthorized users, and hides ⋯ when menu is empty", () => {
    const unauthorizedHtml = renderToStaticMarkup(
      <PeriodRowMenuContent
        links={menuLinks}
        triggerLabel="İşlemler"
        closePeriod={null}
      />,
    );
    expect(unauthorizedHtml).not.toContain("Dönemi kapat");
    expect(unauthorizedHtml).not.toContain("<hr ");

    const nonClosableHtml = renderToStaticMarkup(
      <PeriodRowMenuContent
        links={menuLinks}
        triggerLabel="İşlemler"
        closePeriod={{
          periodId: "c",
          periodNameAccusative: "Sprint 2 – Çınar dönemini",
          isClosable: false,
          source: "system",
        }}
      />,
    );
    expect(nonClosableHtml).not.toContain("Dönemi kapat");
    expect(nonClosableHtml).not.toContain("<hr ");

    // Active inventory period has no Puanlama ayarları/Kapsam/Düzenle/Sil links:
    // the menu trigger shows only when Dönemi kapat is available.
    const activeInventory = item({ id: "inv-a", status: "active", source: "baseline_inventory" });
    const withPermission = renderToStaticMarkup(
      <PeriodList {...data([activeInventory], { canClosePeriods: true })} now={NOW} />,
    );
    expect(withPermission).toContain("diğer işlemleri");

    const withoutPermission = renderToStaticMarkup(
      <PeriodList {...data([activeInventory], { canClosePeriods: false })} now={NOW} />,
    );
    expect(withoutPermission).not.toContain("diğer işlemleri");

    const closedInventory = item({ id: "inv-c", status: "closed", source: "baseline_inventory" });
    const closedInventoryHtml = renderToStaticMarkup(
      <PeriodList {...data([closedInventory], { canClosePeriods: true })} now={NOW} />,
    );
    expect(closedInventoryHtml).not.toContain("diğer işlemleri");

    // Standalone PeriodRowMenu with no visible menu items and non-closable closePeriod emits no trigger.
    const emptyMenuHtml = renderToStaticMarkup(
      <PeriodRowMenu
        links={[]}
        triggerLabel="Boş menü"
        closePeriod={{
          periodId: "inv-c",
          periodNameAccusative: "Envanter dönemini",
          isClosable: false,
          source: "baseline_inventory",
        }}
      />,
    );
    expect(emptyMenuHtml).toBe("");
  });
});

describe("Sprint cards and standalone section (Revize 17)", () => {
  it("renders sprint cards with accessible headings, captions, completion %, and status summary badges", () => {
    const periods = [
      item({
        id: "s1-a",
        sprintId: 1,
        sprintName: "Demo · Sprint 1",
        teamName: "Demo · Ekip A",
        teamId: 10,
        status: "published",
        startsAt: "2026-12-07T06:00:00Z",
        endsAt: "2026-12-11T15:00:00Z",
      }),
      item({
        id: "s1-b",
        sprintId: 1,
        sprintName: "Demo · Sprint 1",
        teamName: "Demo · Ekip B",
        teamId: 11,
        status: "active",
        startsAt: "2026-12-07T06:00:00Z",
        endsAt: "2026-12-11T15:00:00Z",
      }),
      item({
        id: "s2-a",
        sprintId: 2,
        sprintName: "Demo · Sprint 2",
        teamName: "Demo · Ekip A",
        teamId: 10,
        status: "draft",
        startsAt: "2026-12-14T06:00:00Z",
        endsAt: "2026-12-18T15:00:00Z",
      }),
    ];

    const html = renderToStaticMarkup(
      <PeriodList
        {...data(periods, {
          participationByPeriodId: {
            "s1-a": { assigned: 10, completed: 10 },
            "s1-b": { assigned: 10, completed: 5 },
          },
        })}
        now={NOW}
      />,
    );

    expect(html).toContain("Sprint değerlendirmeleri");
    expect(html).toContain('aria-labelledby="sprint-group-2"');
    expect(html).toContain('aria-labelledby="sprint-group-1"');
    // Sprint 2 is newer than Sprint 1, so its card appears first.
    expect(html.indexOf('id="sprint-group-2"')).toBeLessThan(html.indexOf('id="sprint-group-1"'));
    // Sprint 1 caption and metadata.
    expect(html).toContain(">Demo · Sprint 1 değerlendirme dönemleri</caption>");
    expect(html).toContain("2 dönem · 7 – 11 Aralık 2026 · %75 tamamlandı");
    expect(html).toContain("1</span> yayımlandı");
    expect(html).toContain("1</span> açık");
    // Draft-only Sprint 2 omits percentage.
    expect(html).toContain("1 dönem · 14 – 18 Aralık 2026</p>");
    expect(html).not.toContain("1 dönem · 14 – 18 Aralık 2026 · %");
    // Team column replaces repeated sprint column; row actions stay inside the card.
    expect(html).toContain(">Ekip</th>");
    expect(html).toContain('aria-label="Demo · Sprint 1 – Demo · Ekip A döneminin soruları"');
    expect(html).not.toContain("Sprintten bağımsız değerlendirmeler");
  });

  it("renders standalone periods in their own section and hides empty sprint groups after filtering", () => {
    const periods = [
      item({ id: "s1", sprintId: 1, sprintName: "Sprint 1", teamName: "Ekip A", status: "published" }),
      item({
        id: "inv-base",
        sprintId: null,
        teamId: null,
        teamName: "—",
        sprintName: "Demo · Başlangıç envanteri",
        source: "baseline_inventory",
        status: "published",
        startsAt: "2026-11-30T06:00:00Z",
        endsAt: "2026-12-01T15:00:00Z",
      }),
      item({
        id: "inv-end",
        sprintId: null,
        teamId: null,
        teamName: "—",
        sprintName: "Demo · Bitiş envanteri",
        source: "end_inventory",
        status: "active",
        startsAt: "2026-12-20T06:00:00Z",
        endsAt: "2026-12-22T20:59:00Z",
      }),
    ];

    const allHtml = renderToStaticMarkup(<PeriodList {...data(periods)} now={NOW} />);
    expect(allHtml).toContain('aria-labelledby="standalone-periods-heading"');
    expect(allHtml).toContain("Sprintten bağımsız değerlendirmeler");
    expect(allHtml).toContain(">Sprintten bağımsız değerlendirmeler</caption>");
    expect(allHtml).toContain(">Değerlendirme</th>");
    expect(allHtml).toContain("Demo · Başlangıç envanteri");
    expect(allHtml).toContain("Demo · Bitiş envanteri");

    // Filtering to active hides Sprint 1 card completely (no empty card).
    const activeOnly = renderToStaticMarkup(
      <PeriodList {...data(periods)} statusFilter="active" now={NOW} />,
    );
    expect(activeOnly).not.toContain('aria-labelledby="sprint-group-1"');
    expect(activeOnly).not.toContain(">Sprint değerlendirmeleri</h2>");
    expect(activeOnly).toContain('aria-labelledby="standalone-periods-heading"');
    expect(activeOnly).toContain("Demo · Bitiş envanteri");
    expect(activeOnly).not.toContain("Demo · Başlangıç envanteri");
  });
});

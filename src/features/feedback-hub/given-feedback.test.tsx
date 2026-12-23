import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/geri-bildirimler",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import {
  buildGivenFeedbackData,
  parseFeedbackHubTab,
  parseGivenFeedbackParams,
  type RawGivenAssignmentRow,
} from "./given-feedback";
import { GivenFeedbackView } from "./given-feedback-view";

const NOW = new Date("2026-12-21T12:00:00.000Z");
const PERIOD_OPEN = "11111111-1111-4111-8111-111111111111";
const PERIOD_CLOSED = "22222222-2222-4222-8222-222222222222";

const SAMPLE_ROWS: RawGivenAssignmentRow[] = [
  {
    id: "a-self",
    raterId: "u-me",
    rateeId: "u-me",
    rateeName: "Deniz Aydın",
    teamName: "Divizyon Günlüğü",
    raterType: "self",
    status: "pending",
    removedAt: null,
    periodId: PERIOD_OPEN,
    periodTitle: "SPR-01 · Divizyon Günlüğü",
    sprintName: "SPR-01",
    periodStatus: "active",
    periodStartsAt: "2026-12-20T06:00:00Z",
    periodEndsAt: "2026-12-22T20:59:00Z",
  },
  {
    id: "a-peer-pending",
    raterId: "u-me",
    rateeId: "u-1",
    rateeName: "Can Demir",
    teamName: "Divizyon Günlüğü",
    raterType: "teammate",
    status: "pending",
    removedAt: null,
    periodId: PERIOD_OPEN,
    periodTitle: "SPR-01 · Divizyon Günlüğü",
    sprintName: "SPR-01",
    periodStatus: "active",
    periodStartsAt: "2026-12-20T06:00:00Z",
    periodEndsAt: "2026-12-22T20:59:00Z",
  },
  {
    id: "a-peer-draft",
    raterId: "u-me",
    rateeId: "u-2",
    rateeName: "İrem Kaya",
    teamName: "Divizyon Günlüğü",
    raterType: "teammate",
    status: "draft",
    removedAt: null,
    periodId: PERIOD_OPEN,
    periodTitle: "SPR-01 · Divizyon Günlüğü",
    sprintName: "SPR-01",
    periodStatus: "active",
    periodStartsAt: "2026-12-20T06:00:00Z",
    periodEndsAt: "2026-12-22T20:59:00Z",
  },
  {
    id: "a-mentor-done",
    raterId: "u-me",
    rateeId: "u-3",
    rateeName: "Mert Mentor",
    teamName: "Divizyon Günlüğü",
    raterType: "member_to_mentor",
    status: "completed",
    removedAt: null,
    periodId: PERIOD_OPEN,
    periodTitle: "SPR-01 · Divizyon Günlüğü",
    sprintName: "SPR-01",
    periodStatus: "active",
    periodStartsAt: "2026-12-20T06:00:00Z",
    periodEndsAt: "2026-12-22T20:59:00Z",
  },
  {
    id: "a-other-user",
    raterId: "u-someone-else",
    rateeId: "u-3",
    rateeName: "Gizli Kişi",
    teamName: "Marketplace",
    raterType: "teammate",
    status: "pending",
    removedAt: null,
    periodId: PERIOD_OPEN,
    periodTitle: "SPR-01 · Divizyon Günlüğü",
    sprintName: "SPR-01",
    periodStatus: "active",
    periodStartsAt: "2026-12-20T06:00:00Z",
    periodEndsAt: "2026-12-22T20:59:00Z",
  },
  {
    id: "a-closed",
    raterId: "u-me",
    rateeId: "u-4",
    rateeName: "Ayşe Yılmaz",
    teamName: "Divizyon Günlüğü",
    raterType: "teammate",
    status: "pending",
    removedAt: null,
    periodId: PERIOD_CLOSED,
    periodTitle: "SPR-03 · Divizyon Günlüğü",
    sprintName: "SPR-03",
    periodStatus: "closed",
    periodStartsAt: "2026-12-10T06:00:00Z",
    periodEndsAt: "2026-12-15T15:00:00Z",
  },
];

describe("parseFeedbackHubTab", () => {
  it("defaults to gelen and switches to verilen when requested", () => {
    expect(parseFeedbackHubTab(undefined)).toBe("gelen");
    expect(parseFeedbackHubTab("gelen")).toBe("gelen");
    expect(parseFeedbackHubTab("verilen")).toBe("verilen");
    expect(parseFeedbackHubTab("other")).toBe("gelen");
  });
});

describe("buildGivenFeedbackData", () => {
  it("Tüm ekipler lists every team of the sprint, a chosen team only its own", () => {
    const rows = SAMPLE_ROWS.filter((row) => row.id === "a-peer-pending").flatMap((row) => [
      { ...row, id: "t1", sprintId: 5 },
      { ...row, id: "t2", sprintId: 5, periodId: PERIOD_CLOSED, periodStatus: "closed" as const, periodEndsAt: "2026-12-24T20:59:00Z" },
      { ...row, id: "t3", sprintId: 6, periodId: "33333333-3333-4333-8333-333333333333", periodStartsAt: "2026-01-01T06:00:00Z" },
    ]);
    const all = buildGivenFeedbackData(rows, "u-me", parseGivenFeedbackParams({}), NOW);
    expect(all.items.map((item) => item.id).sort()).toEqual(["t1", "t2"]);
    expect(all.selectedPeriod).toMatchObject({ title: "Tüm ekipler", status: "active", endsAt: "2026-12-24T20:59:00Z" });
    const html = renderToStaticMarkup(<GivenFeedbackView data={all} />);
    expect(html).toContain('name="ekip" value="tum"');

    const one = buildGivenFeedbackData(rows, "u-me", parseGivenFeedbackParams({ degerlendirme: PERIOD_OPEN }), NOW);
    expect(one.items.map((item) => item.id)).toEqual(["t1"]);
  });

  it("excludes self evaluations and other users' tasks, computing accurate status counts", () => {
    const data = buildGivenFeedbackData(
      SAMPLE_ROWS,
      "u-me",
      parseGivenFeedbackParams({}),
      NOW,
    );

    expect(data.selectedPeriod?.id).toBe(PERIOD_OPEN);
    expect(data.counts).toEqual({
      total: 3,
      pending: 1,
      draft: 1,
      completed: 1,
    });
    expect(data.items.map((item) => item.id)).toEqual([
      "a-peer-pending",
      "a-peer-draft",
      "a-mentor-done",
    ]);
    expect(data.items.find((item) => item.id === "a-peer-pending")?.actionLabel).toBe(
      "Değerlendir →",
    );
    expect(data.items.find((item) => item.id === "a-peer-draft")?.actionLabel).toBe(
      "Devam et →",
    );
    expect(data.items.find((item) => item.id === "a-mentor-done")?.actionLabel).toBe(
      "Gönderdiğimi gör →",
    );
  });

  it("filters by type, search query, and status while keeping tab counts pre-status-filter", () => {
    const data = buildGivenFeedbackData(
      SAMPLE_ROWS,
      "u-me",
      parseGivenFeedbackParams({ tur: "teammate", durum: "draft", ara: "irem" }),
      NOW,
    );

    expect(data.counts).toEqual({
      total: 1,
      pending: 0,
      draft: 1,
      completed: 0,
    });
    expect(data.items.map((item) => item.rateeName)).toEqual(["İrem Kaya"]);
  });

  it("opens the form with the way back to the same period and filters", () => {
    const data = buildGivenFeedbackData(
      SAMPLE_ROWS,
      "u-me",
      parseGivenFeedbackParams({ durum: "draft", ara: "irem" }),
      NOW,
    );
    const href = new URL(data.items[0]?.href ?? "", "http://localhost");
    expect(href.pathname).toBe(`/degerlendirmeler/${data.items[0]?.id}`);
    const back = new URL(href.searchParams.get("geri") ?? "", "http://localhost");
    expect(back.pathname).toBe("/geri-bildirimler");
    expect(Object.fromEntries(back.searchParams)).toEqual({
      gorunum: "verilen",
      degerlendirme: data.selectedPeriod?.id,
      durum: "draft",
      ara: "irem",
    });
  });

  it("marks pending tasks in closed periods as Süresi geçti with no action link", () => {
    const data = buildGivenFeedbackData(
      SAMPLE_ROWS,
      "u-me",
      parseGivenFeedbackParams({ degerlendirme: PERIOD_CLOSED }),
      NOW,
    );

    expect(data.selectedPeriod?.statusLabel).toBe("Kapandı");
    expect(data.items[0]).toMatchObject({
      status: "not_completed",
      statusLabel: "Süresi geçti",
      actionKind: "expired",
      actionLabel: "Süresi geçti",
      href: null,
    });
  });
});

describe("GivenFeedbackView", () => {
  it("renders summary line, status tabs with counts, filters, and action labels", () => {
    const data = buildGivenFeedbackData(
      SAMPLE_ROWS,
      "u-me",
      parseGivenFeedbackParams({}),
      NOW,
    );
    const html = renderToStaticMarkup(<GivenFeedbackView data={data} />);

    expect(html).toContain("Başkalarına yaptığım değerlendirmeler");
    expect(html).toContain("3 atanan görev • 1 bekliyor • 1 devam ediyor • 1 tamamlandı");
    expect(html).toContain("Tümü (3)");
    expect(html).toContain("Bekliyor (1)");
    expect(html).toContain("Devam ediyor (1)");
    expect(html).toContain("Tamamlandı (1)");
    // Efe (23 Ara): the whole row is the link; its name says the action, no button or arrow.
    expect(html.match(/data-slot="row-link"/g)).toHaveLength(3);
    expect(html).toMatch(/aria-label="[^"]+: Değerlendir"/);
    expect(html).toMatch(/aria-label="[^"]+: Devam et"/);
    expect(html).toMatch(/aria-label="[^"]+: Gönderdiğimi gör"/);
    expect(html).not.toContain("→");
    expect(html).not.toContain(">İşlem<");
    expect(html).not.toContain("Deniz Aydın");
    expect(html).not.toContain("Gizli Kişi");
    expect(html).not.toContain('id="given-type-filter"');
    expect(html).toContain('aria-label="Değerlendirme türüne göre filtrele"');
    expect(html).toContain("Tüm türler");
    expect(html).toContain("Akran");
    expect(html).toContain("Mentor");
    expect(html).toContain("Yürütücü");
  });

  it("preserves search/status params in header type filter and updates tab counts by selected type", () => {
    const data = buildGivenFeedbackData(
      SAMPLE_ROWS,
      "u-me",
      parseGivenFeedbackParams({ tur: "teammate", durum: "draft", ara: "irem" }),
      NOW,
    );
    const html = renderToStaticMarkup(<GivenFeedbackView data={data} />);

    expect(html).toContain('aria-label="Değerlendirme türüne göre filtrele"');
    expect(html).toMatch(/<option value="teammate" selected="">Akran<\/option>/);
    expect(html).toContain('<input type="hidden" name="gorunum" value="verilen"/>');
    expect(html).toContain("gorunum=verilen");
    expect(html).toContain('<input type="hidden" name="durum" value="draft"/>');
    expect(html).toContain('<input type="hidden" name="ara" value="irem"/>');
    expect(html).toContain('<input type="hidden" name="tur" value="teammate"/>');
    expect(html).toContain("Tümü (1)");
    expect(html).toContain("Devam ediyor (1)");
    expect(html).toContain("Bekliyor (0)");
  });

  it("keeps column-header type filter visible when filtered results are empty", () => {
    const data = buildGivenFeedbackData(
      SAMPLE_ROWS,
      "u-me",
      parseGivenFeedbackParams({ tur: "program_team" }),
      NOW,
    );
    const html = renderToStaticMarkup(<GivenFeedbackView data={data} />);

    expect(html).toContain("Eşleşen görev yok");
    expect(html).toContain('aria-label="Değerlendirme türüne göre filtrele"');
    expect(html).toMatch(/<option value="program_team" selected="">Yürütücü<\/option>/);
  });
});

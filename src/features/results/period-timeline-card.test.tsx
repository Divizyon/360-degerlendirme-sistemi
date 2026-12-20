import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import type { OverallCompletionData } from "./completion";
import { buildTimeline, type PeriodMilestone } from "./period-milestones";
import { PeriodTimelineCard } from "./period-timeline-card";
import { TeamOverviewView } from "./team-overview-view";

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

const STAGES: PeriodMilestone[] = [
  { title: "Ana Envanter", subtitle: "Program başı", startsOn: "2026-11-19", endsOn: null },
  { title: "1. iterasyon", subtitle: null, startsOn: "2026-11-25", endsOn: "2026-12-03" },
  { title: "Sprint geliştirme", subtitle: null, startsOn: "2026-12-03", endsOn: "2026-12-18" },
  { title: "Showcase", subtitle: null, startsOn: "2026-12-19", endsOn: null },
  { title: "Değerlendirmeler", subtitle: null, startsOn: "2026-12-14", endsOn: "2026-12-25" },
  { title: "Ana Envanter", subtitle: "Program sonu", startsOn: "2027-01-10", endsOn: null },
];

const RATE = { assigned: 3, completed: 1, remaining: 2, percent: 33 };
const DATA: OverallCompletionData = {
  periods: [],
  selectedPeriod: {
    id: "p1",
    title: "2026 Güz Dönemi",
    status: "active",
    statusLabel: "Açık",
    startsAt: "2026-11-30T21:00:00Z",
    endsAt: "2027-01-10T20:59:00Z",
  },
  completion: RATE,
  teamCompletions: [{ teamId: 7, teamName: "Çınar", completion: RATE }],
  participantsByTeam: [],
};

describe("PeriodTimelineCard (Efe rev42)", () => {
  it("lists the stages in order with their labels and marks today's stage as the current step", () => {
    const html = renderToStaticMarkup(
      <PeriodTimelineCard periodTitle="2026 Güz Dönemi" steps={buildTimeline(STAGES, "2026-12-20")} />,
    );
    expect(text(html)).toContain("2026 Güz Dönemi takvimi");
    expect(html.match(/<li/g)).toHaveLength(6);
    expect(text(html)).toContain(
      "Ana Envanter (Tamamlandı) Program başı 1. iterasyon (Tamamlandı) 25 Kas – 3 Ara Sprint geliştirme (Tamamlandı) 3–18 Ara Showcase (Tamamlandı) 19 Ara Değerlendirmeler (Şu an) 14–25 Ara Ana Envanter (Gelecek) Program sonu",
    );
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toMatch(/<li aria-current="step"[^>]*>(?:(?!<\/li>).)*Değerlendirmeler/);
  });

  it("renders nothing without stages", () => {
    expect(renderToStaticMarkup(<PeriodTimelineCard periodTitle="x" steps={[]} />)).toBe("");
  });

  it("sits at the bottom of the overview, and the overview has no calendar without the table", () => {
    const withCalendar = renderToStaticMarkup(
      <TeamOverviewView data={DATA} timeline={buildTimeline(STAGES, "2026-12-20")} />,
    );
    expect(withCalendar.indexOf("takvimi")).toBeGreaterThan(withCalendar.indexOf("Çınar"));

    const without = renderToStaticMarkup(<TeamOverviewView data={DATA} />);
    expect(without).not.toContain("takvimi");
    expect(text(without)).toContain("Çınar");
  });
});

describe("PeriodTimelineCard team labels (Efe, 21 Ara)", () => {
  it("shows the teams under a stage only some evaluations have", () => {
    const steps = buildTimeline(
      [
        { title: "Showcase", subtitle: null, startsOn: "2026-12-19", endsOn: null, scopeLabel: null },
        { title: "Showcase", subtitle: null, startsOn: "2026-12-20", endsOn: null, scopeLabel: "Marketplace" },
      ],
      "2026-12-01",
    );
    const html = renderToStaticMarkup(<PeriodTimelineCard periodTitle="2026 Güz Dönemi" steps={steps} />);
    expect(html.match(/>Marketplace</g)).toHaveLength(1);
  });
});

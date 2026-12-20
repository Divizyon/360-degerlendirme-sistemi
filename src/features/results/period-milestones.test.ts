import { describe, expect, it } from "vitest";

import {
  buildTimeline,
  currentMilestoneIndex,
  istanbulToday,
  mergeMilestoneGroups,
  milestoneDateLabel,
  toPeriodMilestones,
  type PeriodMilestone,
} from "./period-milestones";

const stage = (title: string, startsOn: string | null, endsOn: string | null, subtitle: string | null = null) =>
  ({ title, subtitle, startsOn, endsOn }) satisfies PeriodMilestone;

// The local 2026 Güz rows (Opus 2): Ana Envanter has both a date and a subtitle.
const STAGES = [
  stage("Ana Envanter", "2026-11-19", null, "Program başı"),
  stage("1. iterasyon", "2026-11-25", "2026-12-03"),
  stage("Sprint geliştirme", "2026-12-03", "2026-12-18"),
  stage("Showcase", "2026-12-19", null),
  stage("Değerlendirmeler", "2026-12-14", "2026-12-25"),
  stage("Ana Envanter", "2027-01-10", null, "Program sonu"),
];

describe("toPeriodMilestones (Efe rev42)", () => {
  it("orders rows by sort_order and keeps the subtitle", () => {
    const rows = [
      { title: "B", subtitle: null, starts_on: "2026-12-19", ends_on: "2026-12-19", sort_order: 2 },
      { title: "A", subtitle: " Program başı ", starts_on: null, ends_on: null, sort_order: 1 },
    ];
    expect(toPeriodMilestones(rows)).toEqual([
      { title: "A", subtitle: "Program başı", startsOn: null, endsOn: null, sortOrder: 1 },
      { title: "B", subtitle: null, startsOn: "2026-12-19", endsOn: "2026-12-19", sortOrder: 2 },
    ]);
  });

  it("gives no stages for missing or malformed data, so the card stays hidden", () => {
    expect(toPeriodMilestones(null)).toEqual([]);
    expect(toPeriodMilestones([{ title: "", starts_on: "19 Ara" }])).toEqual([]);
    expect(toPeriodMilestones({ message: "relation does not exist" })).toEqual([]);
  });
});

describe("milestoneDateLabel", () => {
  it("writes one day, a range in one month and a range across months", () => {
    expect(milestoneDateLabel(stage("x", "2026-12-19", null))).toBe("19 Ara");
    expect(milestoneDateLabel(stage("x", "2026-12-19", "2026-12-19"))).toBe("19 Ara");
    expect(milestoneDateLabel(stage("x", "2026-12-03", "2026-12-18"))).toBe("3–18 Ara");
    expect(milestoneDateLabel(stage("x", "2026-11-25", "2026-12-03"))).toBe("25 Kas – 3 Ara");
  });

  it("adds the years across years and falls back to the subtitle without dates", () => {
    expect(milestoneDateLabel(stage("x", "2026-12-28", "2027-01-03"))).toBe("28 Ara 2026 – 3 Oca 2027");
    expect(milestoneDateLabel(stage("x", null, null, "Program başı"))).toBe("Program başı");
    // A subtitle wins over the dates (Ana Envanter shows "Program başı").
    expect(milestoneDateLabel(stage("x", "2026-11-19", null, "Program başı"))).toBe("Program başı");
    expect(milestoneDateLabel(stage("x", null, null))).toBeNull();
  });
});

describe("istanbulToday", () => {
  it("uses the Turkey calendar day (UTC+3)", () => {
    expect(istanbulToday(new Date("2026-12-19T20:59:00Z"))).toBe("2026-12-19");
    expect(istanbulToday(new Date("2026-12-19T21:00:00Z"))).toBe("2026-12-20");
  });
});

describe("currentMilestoneIndex and buildTimeline", () => {
  it("marks the stage today falls in; with several, the last matching one", () => {
    expect(currentMilestoneIndex(STAGES, "2026-12-10")).toBe(2);
    // 20 Ara (the local data day): Showcase (19 Ara) is over, Değerlendirmeler is current.
    expect(currentMilestoneIndex(STAGES, "2026-12-20")).toBe(4);
    // The subtitle stages still count with their date.
    expect(currentMilestoneIndex(STAGES, "2026-11-19")).toBe(0);
    // 19 Ara: Showcase and Değerlendirmeler both match → Değerlendirmeler.
    expect(currentMilestoneIndex(STAGES, "2026-12-19")).toBe(4);
    expect(currentMilestoneIndex(STAGES, "2027-01-05")).toBe(-1);
    expect(currentMilestoneIndex(STAGES, "2027-01-10")).toBe(5);
  });

  it("splits the stages into past, current and future", () => {
    const states = buildTimeline(STAGES, "2026-12-10").map((step) => step.state);
    expect(states).toEqual(["past", "past", "current", "future", "future", "future"]);
  });

  it("without a current stage, stages up to the last one that ended are past", () => {
    expect(buildTimeline(STAGES, "2026-11-20").map((step) => step.state)).toEqual([
      "past", "future", "future", "future", "future", "future",
    ]);
    expect(buildTimeline(STAGES, "2027-01-05").map((step) => step.state)).toEqual([
      "past", "past", "past", "past", "past", "future",
    ]);
    expect(buildTimeline(STAGES, "2026-11-01").map((step) => step.state)).toEqual([
      "future", "future", "future", "future", "future", "future",
    ]);
  });

  it("carries the date label of each stage", () => {
    expect(buildTimeline(STAGES, "2026-12-10").map((step) => step.dateLabel)).toEqual([
      "Program başı", "25 Kas – 3 Ara", "3–18 Ara", "19 Ara", "14–25 Ara", "Program sonu",
    ]);
  });
});

describe("mergeMilestoneGroups (Efe, 21 Ara)", () => {
  const withOrder = STAGES.map((item, index) => ({ ...item, sortOrder: index + 1 }));

  it("shows identical stages of all evaluations once, in their order, without a team label", () => {
    const merged = mergeMilestoneGroups([
      { label: "Divizyon Günlüğü", milestones: withOrder },
      { label: "Marketplace", milestones: withOrder },
      { label: "Program İzleme", milestones: withOrder },
    ]);
    expect(merged.map((item) => [item.title, item.subtitle, item.scopeLabel])).toEqual(
      STAGES.map((item) => [item.title, item.subtitle, null]),
    );
  });

  it("keeps differing stages apart, labelled with the teams that have them", () => {
    const later = { ...withOrder[3]!, startsOn: "2026-12-20" };
    const merged = mergeMilestoneGroups([
      { label: "Marketplace", milestones: withOrder },
      { label: "Divizyon Günlüğü", milestones: withOrder.map((item, index) => (index === 3 ? later : item)) },
      { label: "Program İzleme", milestones: withOrder },
      { label: "Takvimsiz", milestones: [] },
    ]);
    const showcases = merged.filter((item) => item.title === "Showcase");
    expect(showcases.map((item) => [item.startsOn, item.scopeLabel])).toEqual([
      ["2026-12-19", "Marketplace, Program İzleme"],
      ["2026-12-20", "Divizyon Günlüğü"],
    ]);
    expect(merged).toHaveLength(STAGES.length + 1);
    expect(merged.filter((item) => item.scopeLabel === null)).toHaveLength(STAGES.length - 1);
  });

  it("is empty when no evaluation has stages", () => {
    expect(mergeMilestoneGroups([])).toEqual([]);
    expect(mergeMilestoneGroups([{ label: "A", milestones: [] }])).toEqual([]);
  });
});

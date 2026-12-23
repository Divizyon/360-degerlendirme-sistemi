import { describe, expect, it } from "vitest";

import type { AssignedEvaluationItem } from "@/features/evaluation/assigned-evaluations";
import type { MyCommentGroup, MyPeriodResultView } from "@/features/results/load-my-results";

import { buildFormsSummary, daysUntilEnd, formatChange, pickComment, shortPeriodTitle } from "./overview";

const NOW = Date.parse("2026-12-22T09:00:00Z");

function form(overrides: Partial<AssignedEvaluationItem> = {}): AssignedEvaluationItem {
  return {
    id: "a1",
    rateeName: "Elif Şahin",
    relation: "teammate",
    relationLabel: "Akran değerlendirmesi",
    periodId: "p1",
    periodTitle: "SPR-01 – Günlük",
    periodStatus: "active",
    periodStartsAt: "2026-12-20T06:00:00Z",
    periodEndsAt: "2026-12-31T20:59:00Z",
    completedAt: null,
    status: "assigned",
    statusLabel: "Bekliyor",
    progress: null,
    ...overrides,
  };
}

describe("buildFormsSummary", () => {
  it("is null when no open period has a form", () => {
    expect(buildFormsSummary([], NOW)).toBeNull();
    expect(buildFormsSummary([form({ periodStatus: "closed" })], NOW)).toBeNull();
  });

  it("counts forms, days and types", () => {
    const summary = buildFormsSummary(
      [form(), form({ status: "draft" }), form({ status: "submitted" }), form({ relation: "self", status: "submitted" })],
      NOW,
    );
    expect(summary).toMatchObject({ total: 4, done: 2, left: 2, expired: 0, percent: 50 });
    expect(summary?.headline).toBe("2 formun kaldı, 9 gün var");
    expect(summary?.description).toBe("SPR-01 – Günlük · Son gün: 31 Aralık, 23:59");
    expect(summary?.types.map(({ label, done, total }) => [label, done, total])).toEqual([
      ["Öz değerlendirme", 1, 1],
      ["Akran", 1, 3],
    ]);
    expect(summary?.calendar).toMatchObject({ todayLabel: "Bugün, 22 Ara", startLabel: "20 Ara başladı", endLabel: "31 Ara kapanıyor" });
  });

  it("opens a started form first, else the first pending one, none when all are done (Efe 23 Ara)", () => {
    expect(buildFormsSummary([form(), form({ id: "a2", status: "draft" })], NOW)?.nextFormId).toBe("a2");
    expect(buildFormsSummary([form({ status: "submitted" }), form({ id: "a3" })], NOW)?.nextFormId).toBe("a3");
    expect(buildFormsSummary([form({ status: "submitted" })], NOW)?.nextFormId).toBeNull();
  });

  it("summarises the period the list opens and counts the other open ones apart", () => {
    const summary = buildFormsSummary(
      [form(), form({ periodId: "p2", periodTitle: "SPR-02", periodEndsAt: "2026-12-22T20:59:00Z" })],
      NOW,
    );
    expect(summary).toMatchObject({ total: 1, left: 1, otherLeft: 1, headline: "1 formun kaldı, bugün son gün" });
    expect(summary?.description).toContain("SPR-02");
  });

  it("gives one last day when the period ends at midnight", () => {
    const summary = buildFormsSummary([form({ periodEndsAt: "2026-12-31T21:00:00Z" })], Date.parse("2026-12-31T09:00:00Z"));
    expect(summary?.headline).toContain("bugün son gün");
    expect(summary?.description).toContain("Son gün: 31 Aralık, 23:59");
    expect(summary?.calendar?.endLabel).toBe("31 Ara kapanıyor");
  });

  it("does not say all done when forms expired", () => {
    const summary = buildFormsSummary([form({ status: "not_completed" }), form({ status: "submitted" })], NOW);
    expect(summary).toMatchObject({ left: 0, expired: 1, headline: "Doldurabileceğin form kalmadı", calendar: null });
    expect(buildFormsSummary([form({ status: "submitted" })], NOW)?.headline).toBe("Bütün formların bitti");
  });
});

describe("daysUntilEnd", () => {
  it("counts Turkey calendar days; an end at midnight belongs to the day before", () => {
    expect(daysUntilEnd("2026-12-22T21:00:00Z", NOW)).toBe(0);
    expect(daysUntilEnd("2026-12-22T21:01:00Z", NOW)).toBe(1);
    expect(daysUntilEnd("bozuk", NOW)).toBeNull();
  });
});

describe("pickComment", () => {
  const view = (comments: MyCommentGroup[]): MyPeriodResultView => ({
    period: { id: "p", title: "SPR-04" },
    competencies: [{ id: "c", name: "Kendi işin", relations: [], comments }],
  });

  it("never shows the person's own comment and keeps peers anonymous", () => {
    expect(pickComment(view([{ relation: "self", raterName: null, kind: "strength", texts: ["Benim"] }]))).toBeNull();
    // Beklenmedik bir ad gelse bile akran yorumunda yazılmaz.
    expect(pickComment(view([{ relation: "teammate", raterName: "Elif Şahin", kind: "strength", texts: ["İyi"] }]))).toEqual({
      periodId: "p",
      text: "İyi",
      author: "Akran · anonim",
      competency: "Kendi işin",
    });
  });

  it("prefers strengths and names mentors", () => {
    const comment = pickComment(
      view([
        { relation: "teammate", raterName: null, kind: "improvement", texts: ["Aaa"] },
        { relation: "mentor", raterName: "Mentor 1", kind: "strength", texts: ["  ", "Net"] },
      ]),
    );
    expect(comment).toMatchObject({ text: "Net", author: "Mentor · Mentor 1" });
  });

  it("is null without results", () => {
    expect(pickComment(null)).toBeNull();
  });
});

describe("labels", () => {
  it("shortens period titles and signs changes", () => {
    expect(shortPeriodTitle("SPR-04 – Divizyon Günlüğü")).toBe("SPR-04");
    expect(shortPeriodTitle("SPR-04 – Günlük · 2. değerlendirme")).toBe("SPR-04 · 2.");
    expect(shortPeriodTitle("Program İzleme · Sprint 1")).toBe("Sprint 1");
    expect(shortPeriodTitle("Program İzleme · Sprint 1 · 2. değerlendirme")).toBe("Sprint 1 · 2.");
    expect(shortPeriodTitle("Bahar SPR-02 – Günlük")).toBe("Bahar SPR-02");
    expect(shortPeriodTitle("Ana Envanter")).toBe("Ana Envanter");
    expect([formatChange(0.2), formatChange(-0.3), formatChange(0)]).toEqual(["+0,2", "−0,3", "0,0"]);
  });
});

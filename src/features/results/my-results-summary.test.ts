import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MY_PERIOD_SCORE_MESSAGES, type MyOverallScore } from "./my-period-scores";
import { MyResultsListView } from "./my-results-list-view";
import { buildMyResultsSummary } from "./my-results-summary";
import { formatResultNotification } from "./result-notifications";

const scored = (score: number): MyOverallScore => ({ status: "scored", score });
const hidden: MyOverallScore = { status: "hidden" };

describe("buildMyResultsSummary", () => {
  it("averages the shown scores and compares the newest period with the one before", () => {
    const summary = buildMyResultsSummary([scored(4.3), scored(3.9)]);

    expect(summary?.average).toBeCloseTo(4.1);
    expect(summary).toMatchObject({ scoredCount: 2, highest: 4.3, latest: 4.3, change: 0.4 });
  });

  it("leaves hidden, not computed and unread periods out of the average", () => {
    expect(buildMyResultsSummary([scored(4), hidden, { status: "not_computed" }, undefined])).toEqual({
      average: 4,
      scoredCount: 1,
      highest: 4,
      latest: 4,
      change: null,
    });
  });

  it("shows no latest score or change when the newest period is hidden", () => {
    expect(buildMyResultsSummary([hidden, scored(4), scored(3)])).toMatchObject({ latest: null, change: null });
  });

  it("computes the change from the displayed, rounded scores", () => {
    expect(buildMyResultsSummary([scored(4.26), scored(3.94)])?.change).toBe(0.4);
  });

  it("returns null when no score can be shown", () => {
    expect(buildMyResultsSummary([])).toBeNull();
    expect(buildMyResultsSummary([hidden, undefined])).toBeNull();
  });
});

describe("MyResultsListView", () => {
  const periods = [
    { id: "p2", title: "Sprint 2", publishedAt: "2026-12-17T11:30:00Z" },
    { id: "p1", title: "Sprint 1", publishedAt: "2026-12-03T07:00:00Z" },
  ];
  const notifications = periods.map((period) => ({
    id: `n-${period.id}`,
    periodId: period.id,
    ...formatResultNotification(period.title),
    createdAt: period.publishedAt,
  }));
  const render = (props: Parameters<typeof MyResultsListView>[0]) =>
    renderToStaticMarkup(createElement(MyResultsListView, props));

  it("shows the notifications with the period name, publish time and a link to the results", () => {
    const html = render({ periods, notifications });

    expect(html).toContain("Sprint 2 değerlendirme sonuçlarınız yayımlandı.");
    expect(html).toContain("17.12.2026 14:30");
    expect(html).toContain("Önceki bildirimler");
    expect(html).toContain("Sprint 1 değerlendirme sonuçlarınız yayımlandı.");
    expect(html.match(/href="\/sonuclarim\/p1"/g)).toHaveLength(2);
    expect(html.match(/href="\/sonuclarim\/p2"/g)).toHaveLength(2);
  });

  it("shows no notification area without notifications", () => {
    const html = render({ periods });

    expect(html).not.toContain("Önceki bildirimler");
    expect(html).not.toContain("Detayları gör");
  });

  it("shows the summary and explains a hidden score instead of showing a number", () => {
    const html = render({ periods, scores: new Map([["p2", scored(4.3)], ["p1", hidden]]) });

    expect(html).toContain("Puanı gösterilen 1 dönemin ortalaması");
    expect(html).toContain("4,3 / 5");
    expect(html).toContain(MY_PERIOD_SCORE_MESSAGES.overallHidden);
  });

  it("still lists the periods when no score could be read", () => {
    const html = render({ periods });

    expect(html).not.toContain("Ortalamanız");
    expect(html).toContain("Sprint 1");
  });
});

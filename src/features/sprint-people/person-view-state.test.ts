import { describe, expect, it } from "vitest";

import {
  evaluationLabel,
  parsePersonTab,
  personPageHref,
  personSprintAverage,
  pickEvaluation,
} from "./person-view-state";

describe("kişi sayfası URL durumu", () => {
  it("reads the tab, Puanlar by default", () => {
    expect(parsePersonTab(undefined)).toBe("puanlar");
    expect(parsePersonTab("yanitlar")).toBe("yanitlar");
    expect(parsePersonTab(["envanter"])).toBe("envanter");
    expect(parsePersonTab("x")).toBe("puanlar");
  });

  it("picks the evaluation from the URL, else the latest round", () => {
    const periods = [
      { periodId: "a", round: 2 },
      { periodId: "b", round: 3 },
    ];
    expect(pickEvaluation(periods, "a")?.periodId).toBe("a");
    expect(pickEvaluation(periods, undefined)?.periodId).toBe("b");
    expect(pickEvaluation(periods, "gone")?.periodId).toBe("b");
    expect(pickEvaluation([], undefined)).toBeNull();
  });

  it("keeps tab and evaluation in the link; Puanlar is the default and left out", () => {
    expect(personPageHref("u 1", 122, { tab: "yanitlar", periodId: "p" })).toBe(
      "/sonuclar/ekipler/kisi/u%201?sprint=122&sekme=yanitlar&degerlendirme=p",
    );
    expect(personPageHref("u", 1, { tab: "puanlar" })).toBe("/sonuclar/ekipler/kisi/u?sprint=1");
  });

  it("names an evaluation without the team and averages the stored overall scores", () => {
    expect(evaluationLabel("Divizyon Günlüğü · Sprint 1 ara değerlendirme", "Divizyon Günlüğü")).toBe("Sprint 1 ara değerlendirme");
    expect(evaluationLabel("Sprint 1", "Çınar")).toBe("Sprint 1");
    expect(personSprintAverage([1.93, 3.28, null])).toBeCloseTo(2.605);
    expect(personSprintAverage([null])).toBeNull();
  });
});

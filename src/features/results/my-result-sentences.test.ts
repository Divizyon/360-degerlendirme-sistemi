import { describe, expect, it } from "vitest";

import {
  changeExtremesSentence,
  journeySentence,
  mostImprovedSentence,
  profileSentence,
  relationChangeSentence,
  selfOthersSentence,
} from "./my-result-sentences";

const change = (name: string, difference: number | null) => ({ id: name, name, first: 3, second: 3, difference });

describe("journeySentence", () => {
  it("names the total and the largest step", () => {
    expect(journeySentence(["S1", "S2", "S3"], [3, 3.2, 4])).toBe("İlk puanından beri 1,0 puan ilerledin. En büyük artış: S3, +0,8.");
  });

  it("says a decrease or no change, and skips periods without a score", () => {
    expect(journeySentence(["S1", "S2"], [4, 3.5])).toBe("İlk puanından beri 0,5 puan geriledin.");
    expect(journeySentence(["S1", "S2", "S3"], [4, null, 4.04])).toBe("Son puanın ilk puanınla aynı.");
  });

  it("is silent with fewer than two scores", () => {
    expect(journeySentence(["S1", "S2"], [4, null])).toBeNull();
  });
});

describe("selfOthersSentence", () => {
  it("says who scores higher and how the distance changed", () => {
    expect(selfOthersSentence([{ self: 4, others: 3 }, { self: 4, others: 3.5 }])).toBe(
      "Her sprintte kendine çevrenden yüksek puan verdin. İki çizgi ilk sprinte göre birbirine yaklaştı.",
    );
    expect(selfOthersSentence([{ self: 3, others: 3.5 }, { self: 3, others: 4 }])).toContain("çevren sana senden yüksek puan verdi. İki çizgi ilk sprinte göre birbirinden uzaklaştı");
  });

  it("compares the distance, also when the lines cross", () => {
    expect(selfOthersSentence([{ self: 4, others: 3.5 }, { self: 3.5, others: 4 }])).toContain("benzer aralıkta kaldı");
  });

  it("is silent when no period has both", () => {
    expect(selfOthersSentence([{ self: 4, others: null }])).toBeNull();
  });
});

describe("mostImprovedSentence", () => {
  it("names every item with the largest increase", () => {
    expect(mostImprovedSentence([change("A", 0.4), change("B", 0.4), change("C", null)], "yetkinliğinde")).toBe("En çok A ve B yetkinliğinde ilerledin, +0,4.");
  });

  it("does not call a decrease progress", () => {
    expect(mostImprovedSentence([change("A", -0.4), change("B", 0)], "bölümünde")).toBe("Puanı yükselen bölüm yok.");
    expect(mostImprovedSentence([change("A", null)], "bölümünde")).toBeNull();
  });
});

describe("comparison sentences", () => {
  it("names the relation that changed the most, up or down", () => {
    expect(relationChangeSentence([{ relation: "self", difference: 0.1 }, { relation: "mentor", difference: -0.6 }])).toBe("En çok mentor puanın değişti, −0,6.");
    expect(relationChangeSentence([{ relation: "self", difference: 0 }])).toBe("Puanların iki dönemde aynı.");
  });

  it("says ilerledin only when the second period is the newer one", () => {
    const changes = [change("A", 0.3), change("B", -0.1)];
    expect(profileSentence(changes, true)).toBe("1 yetkinlikte ilerledin. En çok A, +0,3.");
    expect(profileSentence(changes, false)).not.toContain("ilerledin");
    expect(profileSentence([change("A", 0)], true)).toBe("Bu seçimde ilerleyen yetkinlik yok.");
  });

  it("does not list more than three names", () => {
    const changes = ["A", "B", "C", "D", "E"].map((name) => change(name, 0.9));
    expect(profileSentence(changes, true)).toBe("5 yetkinlikte ilerledin. En çok A, B ve 3 yetkinlik daha, +0,9.");
    expect(mostImprovedSentence(changes, "yetkinliğinde")).toBe("En çok 5 yetkinlikte ilerledin, +0,9.");
    const all = (["self", "teammate", "mentor", "program_team"] as const).map((relation) => ({ relation, difference: 0.9 }));
    expect(relationChangeSentence(all)).toBe("Herkesin puanı aynı kadar değişti, +0,9.");
  });

  it("names the extremes only when they differ", () => {
    expect(changeExtremesSentence([change("A", -0.5), change("B", 0.1)])).toBe("En çok değişen A, en az değişen B");
    expect(changeExtremesSentence([change("A", 0.2), change("B", -0.2)])).toBeNull();
  });
});

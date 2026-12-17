import { describe, expect, it } from "vitest";
import {
  decideAction,
  findReleases,
  parsePullRequests,
  renderBody,
  replaceList,
} from "./release-pr.mjs";

const pull = (number: number, state: string, isCrossRepository = false) => ({
  number,
  state,
  isCrossRepository,
});

describe("parsePullRequests", () => {
  it("reads the PR number from squash commits and skips other commits", () => {
    const log = "fix: menü (#12)\nMerge branch 'x'\nfeat: US 1.2.6 yükleme (#7) (#15)";
    expect(parsePullRequests(log)).toEqual([
      { number: 12, title: "fix: menü" },
      { number: 15, title: "feat: US 1.2.6 yükleme (#7)" },
    ]);
  });

  it("returns an empty list for an empty log", () => {
    expect(parsePullRequests("")).toEqual([]);
  });
});

describe("findReleases", () => {
  it("finds the open release", () => {
    const { open, rejected } = findReleases([pull(9, "OPEN"), pull(8, "CLOSED")]);
    expect(open?.number).toBe(9);
    expect(rejected).toBeNull();
  });

  it("treats the latest closed release as rejected", () => {
    expect(findReleases([pull(9, "CLOSED"), pull(8, "MERGED")]).rejected?.number).toBe(9);
  });

  it("forgets a rejected release after a later one is merged", () => {
    expect(findReleases([pull(9, "MERGED"), pull(8, "CLOSED")]).rejected).toBeNull();
  });

  it("ignores pull requests from forks", () => {
    const result = findReleases([pull(10, "OPEN", true), pull(9, "MERGED")]);
    expect(result).toEqual({ open: null, rejected: null });
  });
});

describe("decideAction", () => {
  const base = { hasOpen: false, pendingCount: 5, newCount: 5, threshold: 5, force: false };

  it("creates at the threshold, waits below it", () => {
    expect(decideAction(base)).toBe("create");
    expect(decideAction({ ...base, pendingCount: 4, newCount: 4 })).toBe("wait");
  });

  it("waits after a rejection until enough new PRs arrive", () => {
    expect(decideAction({ ...base, pendingCount: 14, newCount: 1 })).toBe("wait");
  });

  it("updates an open release instead of creating a second one", () => {
    expect(decideAction({ ...base, hasOpen: true })).toBe("update");
  });

  it("creates below the threshold when forced, but never an empty release", () => {
    expect(decideAction({ ...base, pendingCount: 1, newCount: 0, force: true })).toBe("create");
    expect(decideAction({ ...base, pendingCount: 0, newCount: 0, force: true })).toBe("wait");
  });
});

describe("replaceList", () => {
  it("updates the list and keeps ticked boxes", () => {
    const body = renderBody([{ number: 1, title: "fix: a" }]).replace("- [ ]", "- [x]");
    const next = replaceList(body, [
      { number: 2, title: "fix: b" },
      { number: 1, title: "fix: a" },
    ]);
    expect(next).toContain("- #2 fix: b\n- #1 fix: a");
    expect(next).toContain("giren 2 PR");
    expect(next).toContain("- [x]");
  });

  it("leaves a hand-written description alone", () => {
    expect(replaceList("elle yazıldı", [])).toBeNull();
  });
});

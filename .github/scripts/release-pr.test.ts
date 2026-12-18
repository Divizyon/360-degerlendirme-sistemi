import { describe, expect, it } from "vitest";
import {
  decideAction,
  findIssues,
  parsePullRequests,
  readDevSha,
  releaseUrl,
  renderIssue,
  renderPrBody,
} from "./release-pr.mjs";

const SHA = "a".repeat(40);
const OLD_SHA = "b".repeat(40);
const issue = (number: number, state: string, sha = SHA) => ({
  number,
  state,
  body: `metin\n<!-- yayin-dev:${sha} -->\n`,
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

describe("findIssues", () => {
  it("finds the open issue", () => {
    expect(findIssues([issue(9, "OPEN"), issue(8, "CLOSED")]).open?.number).toBe(9);
  });

  it("counts from the newest closed issue", () => {
    expect(findIssues([issue(9, "CLOSED"), issue(8, "CLOSED", OLD_SHA)])).toEqual({ open: null, countFrom: SHA });
  });

  it("counts everything when there is no closed issue or no valid marker", () => {
    expect(findIssues([])).toEqual({ open: null, countFrom: null });
    expect(findIssues([{ number: 9, state: "CLOSED", body: "<!-- yayin-dev:--all -->" }]).countFrom).toBeNull();
  });
});

describe("decideAction", () => {
  const base = { hasOpen: false, pendingCount: 5, newCount: 5, threshold: 5, force: false };

  it("creates at the threshold, waits below it", () => {
    expect(decideAction(base)).toBe("create");
    expect(decideAction({ ...base, pendingCount: 4, newCount: 4 })).toBe("wait");
  });

  it("waits after the issue was closed by hand until enough new PRs arrive", () => {
    expect(decideAction({ ...base, pendingCount: 14, newCount: 1 })).toBe("wait");
  });

  it("updates an open issue instead of creating a second one", () => {
    expect(decideAction({ ...base, hasOpen: true })).toBe("update");
  });

  it("closes the open issue once everything is released", () => {
    expect(decideAction({ ...base, hasOpen: true, pendingCount: 0, newCount: 0 })).toBe("close");
  });

  it("creates below the threshold when forced, but never an empty release", () => {
    expect(decideAction({ ...base, pendingCount: 1, newCount: 0, force: true })).toBe("create");
    expect(decideAction({ ...base, pendingCount: 0, newCount: 0, force: true })).toBe("wait");
  });
});

describe("renderIssue", () => {
  const pullRequests = [{ number: 12, title: "fix: menü" }];

  it("lists the PRs and stores the dev commit", () => {
    const { title, body } = renderIssue("o/r", pullRequests, SHA);
    expect(title).toBe("Yayın zamanı: 1 PR birikti");
    expect(body).toContain("- #12 fix: menü");
    expect(readDevSha(body)).toBe(SHA);
  });

  it("links to a prefilled dev → main PR", () => {
    const url = new URL(releaseUrl("o/r", pullRequests));
    expect(url.pathname).toBe("/o/r/compare/main...dev");
    expect(url.searchParams.get("title")).toBe("chore: dev → main demo yayını");
    expect(url.searchParams.get("body")).toBe(renderPrBody(pullRequests));
  });

  it("keeps the link valid in Markdown and short enough for GitHub with 50 PRs", () => {
    const many = Array.from({ length: 50 }, (_, index) => ({ number: 1000 + index, title: "x" }));
    const url = releaseUrl("o/r", many);
    expect(url).not.toMatch(/[()\s]/);
    expect(url.length).toBeLessThan(8000);
  });
});

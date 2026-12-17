import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import { buildParticipantCompletionByTeam, type OverallCompletionData } from "./completion";
import { OverallCompletionView } from "./overall-completion-view";

const PERIOD_ID = "11111111-1111-4111-8111-111111111111";

function buildViewData(
  status: "active" | "closed",
  assignments: Parameters<typeof buildParticipantCompletionByTeam>[0],
): OverallCompletionData {
  const teamNames = new Map([[1, "Squad Alfa"]]);
  const userNames = new Map([
    ["u-participant", "Ada Katılımcı"],
    ["u-mentor", "Can Mentor"],
    ["u-pt", "Ece Ekip"],
    ["u-done", "Bora Tamam"],
  ]);

  return {
    periods: [
      {
        id: PERIOD_ID,
        title: "Sprint 5",
        status,
        statusLabel: status === "active" ? "Açık" : "Geçmiş",
        startsAt: "2026-12-10T09:00:00.000Z",
      },
    ],
    selectedPeriod: {
      id: PERIOD_ID,
      title: "Sprint 5",
      status,
      statusLabel: status === "active" ? "Açık" : "Geçmiş",
      startsAt: "2026-12-10T09:00:00.000Z",
    },
    completion: {
      assigned: assignments.length,
      completed: assignments.filter((a) => a.status === "completed").length,
      remaining: assignments.filter((a) => a.status !== "completed").length,
      percent: 25,
    },
    teamCompletions: [
      {
        teamId: 1,
        teamName: "Squad Alfa",
        completion: {
          assigned: assignments.length,
          completed: assignments.filter((a) => a.status === "completed").length,
          remaining: assignments.filter((a) => a.status !== "completed").length,
          percent: 25,
        },
      },
    ],
    participantsByTeam: buildParticipantCompletionByTeam(assignments, teamNames, userNames),
  };
}

describe("OverallCompletionView reminder buttons (US 8.2.1 AC1)", () => {
  it("shows single and bulk reminder buttons only for pending participant tasks in an active period", () => {
    const data = buildViewData("active", [
      { raterId: "u-participant", raterTeamId: 1, raterType: "self", status: "pending" },
      { raterId: "u-mentor", raterTeamId: 1, raterType: "mentor", status: "pending" },
      { raterId: "u-pt", raterTeamId: 1, raterType: "program_team", status: "draft" },
      { raterId: "u-done", raterTeamId: 1, raterType: "teammate", status: "completed" },
    ]);

    const html = renderToStaticMarkup(<OverallCompletionView data={data} />);

    expect(html).toContain("Hepsine hatırlat");
    expect(html).toContain('aria-label="Ada Katılımcı için hatırlatma gönder"');
    expect(html).not.toContain('aria-label="Can Mentor için hatırlatma gönder"');
    expect(html).not.toContain('aria-label="Ece Ekip için hatırlatma gönder"');
    expect(html).not.toContain('aria-label="Bora Tamam için hatırlatma gönder"');
  });

  it("hides both single and bulk reminder buttons when only mentor/program_team tasks are pending", () => {
    const data = buildViewData("active", [
      { raterId: "u-mentor", raterTeamId: 1, raterType: "mentor", status: "pending" },
      { raterId: "u-pt", raterTeamId: 1, raterType: "program_team", status: "draft" },
    ]);

    const html = renderToStaticMarkup(<OverallCompletionView data={data} />);

    expect(html).not.toContain("Hepsine hatırlat");
    expect(html).not.toContain("için hatırlatma gönder");
  });

  it("hides both single and bulk reminder buttons on closed periods", () => {
    const data = buildViewData("closed", [
      { raterId: "u-participant", raterTeamId: 1, raterType: "self", status: "pending" },
    ]);

    const html = renderToStaticMarkup(<OverallCompletionView data={data} />);

    expect(html).not.toContain("Hepsine hatırlat");
    expect(html).not.toContain("için hatırlatma gönder");
  });
});

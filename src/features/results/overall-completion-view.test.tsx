import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import { buildParticipantCompletionByTeam, type OverallCompletionData } from "./completion";
import { OverallCompletionView, teamRateBadgeVariant, teamRateLabel } from "./overall-completion-view";
import { SendBulkReminderButton } from "./send-bulk-reminder-button";
import { findParticipationTeam, participationTeamPath } from "./team-progress";
import { TeamProgressView } from "./team-progress-view";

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

  it("wraps completion relation cells and keeps the row reminder action column unwrapped", () => {
    const data = buildViewData("active", [
      {
        raterId: "u-participant",
        raterTeamId: 1,
        raterType: "member_to_program_team",
        status: "pending",
      },
      {
        raterId: "u-participant",
        raterTeamId: 1,
        raterType: "member_to_mentor",
        status: "completed",
      },
    ]);

    // Efe (21 Ara): the participant table moved to the team page.
    const html = renderToStaticMarkup(<TeamProgressView data={data} teamKey="1" />);

    expect(html).toContain("max-w-48 whitespace-normal");
    expect(html).toContain("w-px whitespace-nowrap");
    expect(html).toContain(">Hatırlat</button>");
    expect(html).not.toContain('data-slot="status-message"');
  });

  it("renders SendBulkReminderButton feedback in a StatusMessage unless delegated to parent", () => {
    const standaloneHtml = renderToStaticMarkup(
      <SendBulkReminderButton
        periodId={PERIOD_ID}
        initialFeedback={{
          kind: "success",
          message: "8 kişiye hatırlatma gönderildi. 2 kişi bugün zaten hatırlatılmıştı.",
        }}
      />,
    );

    expect(standaloneHtml).toContain(">Hepsine hatırlat</button>");
    expect(standaloneHtml).toContain('role="status"');
    expect(standaloneHtml).toContain(
      "8 kişiye hatırlatma gönderildi. 2 kişi bugün zaten hatırlatılmıştı.",
    );

    const delegatedHtml = renderToStaticMarkup(
      <SendBulkReminderButton
        periodId={PERIOD_ID}
        onFeedback={vi.fn()}
        initialFeedback={{
          kind: "success",
          message: "8 kişiye hatırlatma gönderildi.",
        }}
      />,
    );

    expect(delegatedHtml).toContain(">Hepsine hatırlat</button>");
    expect(delegatedHtml).not.toContain('data-slot="status-message"');
  });
});

describe("OverallCompletionView prototype summary (Değerlendirme takibi)", () => {
  const assignments = [
    { raterId: "u-participant", raterTeamId: 1, raterType: "self", status: "pending" },
    { raterId: "u-mentor", raterTeamId: 1, raterType: "mentor", status: "pending" },
    { raterId: "u-pt", raterTeamId: 1, raterType: "program_team", status: "draft" },
    { raterId: "u-done", raterTeamId: 1, raterType: "teammate", status: "completed" },
  ] as const;

  it("shows the ring, the three counts and the relation donut from loaded data", () => {
    const html = renderToStaticMarkup(
      <OverallCompletionView data={buildViewData("active", [...assignments])} />,
    );

    expect(html).toContain('aria-label="Değerlendirme tamamlama oranı"');
    expect(html).toContain('aria-valuenow="25"');
    expect(html).toMatch(/>Atanan görev<\/dt><dd[^>]*>4<\/dd>/);
    expect(html).toMatch(/>Tamamlanan görev<\/dt><dd[^>]*>1<\/dd>/);
    expect(html).toMatch(/>Kalan görev<\/dt><dd[^>]*>3<\/dd>/);
    expect(html).toContain("İlişki türüne göre tamamlanan görevler: Öz 0, Akran 1, Mentor → Üye 0, Program ekibi → Üye 0");
  });

  it("lists people with open tasks without adding reminder buttons there", () => {
    const html = renderToStaticMarkup(
      <OverallCompletionView data={buildViewData("closed", [...assignments])} />,
    );

    expect(html).toContain(">Bekleyenler</h2>");
    expect(html).toContain("Squad Alfa · 1 görev bekliyor");
    expect(html).not.toContain("Bora Tamam</p>");
    expect(html).not.toContain("için hatırlatma gönder");
  });
});

describe("OverallCompletionView dark card and pending reminders (tur 2)", () => {
  it("shows days left, last 7 days and reminder buttons in the pending card", () => {
    const data = buildViewData("active", [
      { raterId: "u-participant", raterTeamId: 1, raterType: "self", status: "pending" },
      { raterId: "u-done", raterTeamId: 1, raterType: "teammate", status: "completed" },
    ]);
    data.activity = {
      daysLeft: 3,
      lastSevenDays: [
        { date: "2026-12-12", count: 1 },
        { date: "2026-12-13", count: 0 },
        { date: "2026-12-14", count: 0 },
        { date: "2026-12-15", count: 0 },
        { date: "2026-12-16", count: 0 },
        { date: "2026-12-17", count: 0 },
        { date: "2026-12-18", count: 2 },
      ],
    };

    const html = renderToStaticMarkup(<OverallCompletionView data={data} />);

    expect(html).toContain(">Değerlendirme takibi</h1>");
    expect(html).toContain("Dönemin bitmesine");
    expect(html).toContain(">3 gün</p>");
    expect(html).toContain("Cum: 2 görev");
    const pending = html.slice(html.indexOf(">Bekleyenler</h2>"));
    expect(pending).toContain('aria-label="Ada Katılımcı için hatırlatma gönder"');
  });

  it("shows a dash when activity is not loaded", () => {
    const data = buildViewData("active", [
      { raterId: "u-participant", raterTeamId: 1, raterType: "self", status: "pending" },
    ]);
    const html = renderToStaticMarkup(<OverallCompletionView data={data} />);
    expect(html).toContain(">—</p>");
    expect(html).toContain("Henüz veri yok.");
  });
});

describe("teamRateBadgeVariant", () => {
  it("colours rates like the prototype", () => {
    expect(teamRateBadgeVariant(100)).toBe("success");
    expect(teamRateBadgeVariant(59)).toBe("error");
    expect(teamRateBadgeVariant(60)).toBe("warning");
    expect(teamRateBadgeVariant(99)).toBe("warning");
  });
});

describe("teamRateLabel", () => {
  it("names the team rate apart from assignment statuses, same thresholds as the colours", () => {
    expect(teamRateLabel(100)).toBe("Hepsi tamam");
    expect(teamRateLabel(99)).toBe("İyi gidiyor");
    expect(teamRateLabel(60)).toBe("İyi gidiyor");
    expect(teamRateLabel(59)).toBe("Düşük");
    for (const percent of [0, 59, 60, 99, 100]) {
      expect(["Bekliyor", "Devam ediyor", "Tamamlandı", "Süresi geçti", "Geride"]).not.toContain(teamRateLabel(percent));
    }
  });
});

// Efe (21 Ara) "sayfa çok uzun": the per-team participant tables left /ilerleme; each team row
// opens /ilerleme/ekip/<teamKey>?donem=<id> with that team's table, filters and reminder.
describe("Değerlendirme takibi team page", () => {
  const assignments = [
    { raterId: "u-participant", raterTeamId: 1, raterType: "self", status: "pending" },
    { raterId: "u-done", raterTeamId: 1, raterType: "teammate", status: "completed" },
  ] as const;

  it("builds the team page path with the period", () => {
    expect(participationTeamPath("1", PERIOD_ID)).toBe(`/ilerleme/ekip/1?donem=${PERIOD_ID}`);
    expect(participationTeamPath("none", PERIOD_ID)).toBe(`/ilerleme/ekip/none?donem=${PERIOD_ID}`);
  });

  it("drops the participant tables from /ilerleme and links each team row to its page", () => {
    const html = renderToStaticMarkup(<OverallCompletionView data={buildViewData("active", [...assignments])} />);

    expect(html).not.toContain("Katılımcı bazında tamamlanma");
    expect(html).not.toContain("filter-team");
    expect(html).not.toContain("Son hatırlatma");
    expect(html).toContain(`href="/ilerleme/ekip/1?donem=${PERIOD_ID}"`);
    expect(html).toContain("cursor-pointer");
    // The period-wide reminder stays on the summary page.
    expect(html).toContain(">Hepsine hatırlat</button>");
  });

  it("shows the team header, back link, filters without a team filter and the table", () => {
    const html = renderToStaticMarkup(
      <TeamProgressView data={buildViewData("active", [...assignments])} teamKey="1" />,
    );

    expect(html).toContain(`href="/ilerleme?donem=${PERIOD_ID}"`);
    expect(html).toContain("Değerlendirme takibi");
    expect(html).toContain(">Squad Alfa</h1>");
    expect(html).toContain("%25 (1/2)");
    expect(html).toContain('id="filter-person"');
    expect(html).toContain('id="filter-rater-type"');
    expect(html).toContain("Tamamlanma durumu");
    expect(html).not.toContain("filter-team");
    expect(html).toContain("Gönderilen / Toplam");
    expect(html).toContain("Son hatırlatma");
    expect(html).toContain("Ada Katılımcı");
    expect(html).toContain("Bora Tamam");
  });

  it("reminds only this team from the team page", () => {
    const html = renderToStaticMarkup(
      <TeamProgressView data={buildViewData("active", [...assignments])} teamKey="1" />,
    );

    expect(html).toContain('aria-label="Hepsine hatırlat: Squad Alfa ekibinde bekleyen görevi olanlara"');
    expect(html).toContain("Hatırlatma yalnız Squad Alfa ekibinde bekleyen görevi olanlara gider.");
    expect(html).toContain('aria-label="Ada Katılımcı için hatırlatma gönder"');
  });

  it("has no reminders on a closed period", () => {
    const html = renderToStaticMarkup(
      <TeamProgressView data={buildViewData("closed", [...assignments])} teamKey="1" />,
    );

    expect(html).not.toContain("Hepsine hatırlat");
    expect(html).not.toContain("için hatırlatma gönder");
  });

  it("finds only teams of the loaded period (others are a 404)", () => {
    const data = buildViewData("active", [...assignments]);
    expect(findParticipationTeam(data, "1")?.team.teamName).toBe("Squad Alfa");
    expect(findParticipationTeam(data, "2")).toBeNull();
    expect(findParticipationTeam(data, "none")).toBeNull();
  });
});

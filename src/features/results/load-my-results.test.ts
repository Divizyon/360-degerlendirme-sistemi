import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { AUTH_MESSAGES } from "@/lib/auth/roles";
import { SYSTEM_MESSAGES } from "@/lib/system-messages";

import {
  loadMyPeriodResults,
  loadMyResultPeriods,
  toMyResultPeriodRow,
  toMyResultRow,
  type LoadMyPeriodResultsDeps,
  type LoadMyResultPeriodsDeps,
  type MyResultRpcRow,
} from "./load-my-results";
import { RESULT_MESSAGES } from "./messages";
import { MyPeriodResultsView } from "./my-period-results-view";
import { MyResultsListView } from "./my-results-list-view";

const PERIOD_ID = "5eed3000-0000-4000-8000-0000000000a1";
const PERIOD_2_ID = "5eed3000-0000-4000-8000-0000000000a2";
const USER_ID = "00000000-0000-4000-8000-000000000010";
const OTHER_USER_ID = "00000000-0000-4000-8000-000000000099";
const PEER_1_ID = "00000000-0000-4000-8000-000000000021";
const PEER_2_ID = "00000000-0000-4000-8000-000000000022";
const MEMBER_ID = "00000000-0000-4000-8000-000000000031";
const MENTOR_1_ID = "00000000-0000-4000-8000-000000000041";
const MENTOR_2_ID = "00000000-0000-4000-8000-000000000042";
const PROGRAM_TEAM_ID = "00000000-0000-4000-8000-000000000051";

const RPC_RESULT_ROW: MyResultRpcRow = {
  period_id: PERIOD_ID,
  competency_id: "c1",
  rater_type: "teammate",
  rater_id: PEER_1_ID,
  avg_score: 4.25,
  rater_count: 3,
  hidden_by_threshold: true,
};

describe("get_my_results row mapping", () => {
  it("maps only the period id and signed-in participant id for the period list", () => {
    expect(toMyResultPeriodRow(RPC_RESULT_ROW, USER_ID)).toEqual({
      period_id: PERIOD_ID,
      participant_id: USER_ID,
    });
  });

  it("maps every result field and always uses the signed-in participant id", () => {
    expect(toMyResultRow(RPC_RESULT_ROW, USER_ID)).toEqual({
      participant_id: USER_ID,
      competency_id: "c1",
      rater_type: "teammate",
      rater_id: PEER_1_ID,
      avg_score: 4.25,
      rater_count: 3,
    });
  });

  it("drops the old hidden_by_threshold flag: it is no longer read (PO, 22 Aralık 2026)", () => {
    expect(toMyResultRow(RPC_RESULT_ROW, USER_ID)).not.toHaveProperty("hidden_by_threshold");
  });

  it.each([null, undefined])(
    "normalizes nullish competency, rater and score fields (%s) to null",
    (value) => {
      const row = {
        ...RPC_RESULT_ROW,
        competency_id: value,
        rater_id: value,
        avg_score: value,
      } as unknown as MyResultRpcRow;

      expect(toMyResultRow(row, USER_ID)).toMatchObject({
        participant_id: USER_ID,
        competency_id: null,
        rater_id: null,
        avg_score: null,
      });
    },
  );
});

function makeDetailDeps(
  overrides: Partial<LoadMyPeriodResultsDeps> = {},
): LoadMyPeriodResultsDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const, userId: USER_ID })),
    getPeriod: vi.fn(async () => ({
      id: PERIOD_ID,
      title: "Sprint 4",
      sprint_id: null,
      team_id: null,
      status: "closed",
      result_status: "published",
      source: "system",
    })),
    listSprints: vi.fn(async () => []),
    listTeams: vi.fn(async () => []),
    listMyParticipantResults: vi.fn(async () => [
      {
        participant_id: USER_ID,
        competency_id: "c1",
        rater_type: "self",
        rater_id: null,
        avg_score: 4,
        rater_count: 1,
        hidden_by_threshold: false,
      },
      {
        participant_id: USER_ID,
        competency_id: "c1",
        rater_type: "teammate",
        rater_id: null,
        avg_score: "4.33",
        rater_count: 3,
        hidden_by_threshold: false,
      },
      {
        participant_id: USER_ID,
        competency_id: "c1",
        rater_type: "mentor",
        rater_id: null,
        avg_score: 4,
        rater_count: 2,
        hidden_by_threshold: false,
      },
      {
        participant_id: USER_ID,
        competency_id: "c1",
        rater_type: "mentor",
        rater_id: MENTOR_1_ID,
        avg_score: 5,
        rater_count: 1,
        hidden_by_threshold: false,
      },
      {
        participant_id: USER_ID,
        competency_id: "c1",
        rater_type: "mentor",
        rater_id: MENTOR_2_ID,
        avg_score: 3,
        rater_count: 1,
        hidden_by_threshold: false,
      },
      {
        participant_id: USER_ID,
        competency_id: "c1",
        rater_type: "program_team",
        rater_id: null,
        avg_score: 4.5,
        rater_count: 1,
        hidden_by_threshold: false,
      },
      {
        participant_id: USER_ID,
        competency_id: "c1",
        rater_type: "program_team",
        rater_id: PROGRAM_TEAM_ID,
        avg_score: 4.5,
        rater_count: 1,
        hidden_by_threshold: false,
      },
    ]),
    listMyComments: vi.fn(async () => [
      {
        competency_id: "c1",
        rater_type: "teammate",
        texts: ["Alfa akran yorumu", "Beta akran yorumu", "Zeta akran yorumu"],
        rater_id: null,
      },
      {
        competency_id: "c1",
        rater_type: "mentor",
        texts: ["Birinci mentor yorumu"],
        rater_id: MENTOR_1_ID,
      },
      {
        competency_id: "c1",
        rater_type: "mentor",
        texts: ["İkinci mentor yorumu"],
        rater_id: MENTOR_2_ID,
      },
      {
        competency_id: "c1",
        rater_type: "program_team",
        texts: ["Program yürütücüsü yorumu"],
        rater_id: PROGRAM_TEAM_ID,
      },
    ]),
    listCompetencies: vi.fn(async () => [{ id: "c1", name: "İletişim" }]),
    listUsers: vi.fn(async () => [
      { id: MENTOR_1_ID, name: "Cem", surname: "Arslan" },
      { id: MENTOR_2_ID, name: "Deniz", surname: "Yıldız" },
      { id: PROGRAM_TEAM_ID, name: "Ece", surname: "Kaya" },
    ]),
    logError: vi.fn(),
    ...overrides,
  };
}

function makeListDeps(
  overrides: Partial<LoadMyResultPeriodsDeps> = {},
): LoadMyResultPeriodsDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const, userId: USER_ID })),
    listMyResultPeriodRows: vi.fn(async () => [
      { period_id: PERIOD_ID, participant_id: USER_ID },
      { period_id: PERIOD_2_ID, participant_id: USER_ID },
      { period_id: "other-period", participant_id: OTHER_USER_ID },
    ]),
    listPublishedPeriods: vi.fn(async () => [
      {
        id: PERIOD_ID,
        title: null,
        sprint_id: 1,
        team_id: 2,
        ends_at: "2026-11-15T20:59:00Z",
        published_at: "2026-11-18T10:00:00Z",
        status: "closed",
        result_status: "published",
      },
      {
        id: PERIOD_2_ID,
        title: "Sprint 5",
        sprint_id: null,
        team_id: null,
        ends_at: "2026-12-01T20:59:00Z",
        published_at: "2026-12-03T10:00:00Z",
        status: "closed",
        result_status: "published",
      },
    ]),
    listSprints: vi.fn(async () => [{ id: 1, name: "Sprint 4" }]),
    listTeams: vi.fn(async () => [{ id: 2, name: "Alfa Ekibi" }]),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("loadMyPeriodResults (US 3.2.2)", () => {
  it("skips comments without a competency (inventory set questions)", async () => {
    const listCompetencies = vi.fn(async (): Promise<unknown> => []);
    const res = await loadMyPeriodResults(
      PERIOD_ID,
      makeDetailDeps({
        listMyParticipantResults: vi.fn(async () => []),
        listMyComments: vi.fn(async () => [
          { competency_id: null, rater_type: "self", texts: ["Pratik yapmak"], rater_id: null },
        ]),
        listCompetencies,
      }),
    );

    expect(res).toMatchObject({ ok: true, data: { competencies: [] } });
    expect(listCompetencies).not.toHaveBeenCalled();
  });

  it("splits comments by kind (UI 13) and keeps peer comments anonymous", async () => {
    const res = await loadMyPeriodResults(
      PERIOD_ID,
      makeDetailDeps({
        listMyParticipantResults: vi.fn(async () => [
          {
            participant_id: USER_ID,
            competency_id: "c1",
            rater_type: "teammate",
            rater_id: null,
            avg_score: 4,
            rater_count: 3,
            hidden_by_threshold: false,
          },
        ]),
        listMyComments: vi.fn(async () => [
          { competency_id: "c1", rater_type: "teammate", comment_kind: "strength", texts: ["Net konuşuyor", "Yardımsever"], rater_id: PEER_1_ID },
          { competency_id: "c1", rater_type: "teammate", comment_kind: "improvement", texts: ["Daha erken sorabilir"], rater_id: null },
          { competency_id: "c1", rater_type: "teammate", comment_kind: "unspecified", texts: [], rater_id: null },
        ]),
      }),
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const comments = res.data.competencies[0].comments;
    expect(comments.map((group) => [group.relation, group.raterName, group.kind, [...group.texts].sort()])).toEqual([
      ["teammate", null, "strength", ["Net konuşuyor", "Yardımsever"]],
      ["teammate", null, "improvement", ["Daha erken sorabilir"]],
    ]);
    expect(JSON.stringify(res.data)).not.toContain(PEER_1_ID);
  });

  it("shows peer score as a single stored average per competency (AC1, AC3, AC4)", async () => {
    const deps = makeDetailDeps({
      listMyParticipantResults: vi.fn(async () => [
        // Accidental per-peer row must never leak or override the stored combined average
        {
          participant_id: USER_ID,
          competency_id: "c1",
          rater_type: "teammate",
          rater_id: PEER_1_ID,
          avg_score: 1,
          rater_count: 1,
          hidden_by_threshold: false,
        },
        {
          participant_id: USER_ID,
          competency_id: "c1",
          rater_type: "teammate",
          rater_id: null,
          avg_score: "4.33",
          rater_count: 3,
          hidden_by_threshold: false,
        },
      ]),
    });

    const res = await loadMyPeriodResults(PERIOD_ID, deps);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const peerCell = res.data.competencies[0].relations.find(
      (r) => r.relation === "teammate",
    )!;
    expect(peerCell).toEqual({
      relation: "teammate",
      status: "scored",
      score: 4.33,
      raterCount: 3,
      raters: [],
    });

    const html = renderToStaticMarkup(
      createElement(MyPeriodResultsView, { data: res.data }),
    );
    expect(html).toContain("4,3");
    // Level labels are no longer shown to the participant (Tech Lead, 2026-12-08).
    // "Güçlü yönler" is now a comment tab (UI 13); a level label would be a badge of its own.
    expect(html).not.toMatch(/>Güçlü</);
    expect(html).not.toContain(PEER_1_ID);
  });

  // PO, 22 Aralık 2026: en az 3 akran şartı kalktı. Eski dönemde hidden_by_threshold = true yazılmış
  // ama puanı dolu satır artık gösterilir; akran yorumları da yazarsız görünür.
  it("shows an old peer row marked hidden_by_threshold with its score and keeps peer comments (no threshold)", async () => {
    const deps = makeDetailDeps({
      listMyParticipantResults: vi.fn(async () => [
        {
          participant_id: USER_ID,
          competency_id: "c1",
          rater_type: "teammate",
          rater_id: null,
          avg_score: 4.5,
          rater_count: 2,
          hidden_by_threshold: true,
        },
        {
          participant_id: USER_ID,
          competency_id: "c1",
          rater_type: "mentor",
          rater_id: null,
          avg_score: 4,
          rater_count: 1,
          hidden_by_threshold: false,
        },
        {
          participant_id: USER_ID,
          competency_id: "c1",
          rater_type: "mentor",
          rater_id: MENTOR_1_ID,
          avg_score: 4,
          rater_count: 1,
          hidden_by_threshold: false,
        },
      ]),
      listMyComments: vi.fn(async () => [
        {
          competency_id: "c1",
          rater_type: "teammate",
          texts: ["Tek akranın tahmin edilebilir yorumu"],
          rater_id: null,
        },
        {
          competency_id: "c1",
          rater_type: "mentor",
          texts: ["Mentorun açık yorumu"],
          rater_id: MENTOR_1_ID,
        },
      ]),
    });

    const res = await loadMyPeriodResults(PERIOD_ID, deps);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const competency = res.data.competencies[0];
    const peerCell = competency.relations.find((r) => r.relation === "teammate")!;
    expect(peerCell).toEqual({
      relation: "teammate",
      status: "scored",
      score: 4.5,
      raterCount: 2,
      raters: [],
    });

    expect(competency.comments).toEqual([
      { relation: "teammate", raterName: null, kind: "unspecified", texts: ["Tek akranın tahmin edilebilir yorumu"] },
      { relation: "mentor", raterName: "Cem Arslan", kind: "unspecified", texts: ["Mentorun açık yorumu"] },
    ]);

    const html = renderToStaticMarkup(
      createElement(MyPeriodResultsView, { data: res.data }),
    );
    expect(html).not.toContain(SYSTEM_MESSAGES.insufficientResponses);
    expect(html).toContain("4,5");
    expect(html).toContain("Tek akranın tahmin edilebilir yorumu");
    expect(html).toContain("Mentorun açık yorumu");
  });

  it.each([1, 2])(
    "shows the peer score and comments with %s peer(s), without any rater identity",
    async (raterCount) => {
      const deps = makeDetailDeps({
        listMyParticipantResults: vi.fn(async () => [
          {
            participant_id: USER_ID,
            competency_id: "c1",
            rater_type: "teammate",
            rater_id: null,
            avg_score: 2.5,
            rater_count: raterCount,
            hidden_by_threshold: false,
          },
        ]),
        listMyComments: vi.fn(async () => [
          { competency_id: "c1", rater_type: "teammate", texts: ["Tek akranın yorumu"], rater_id: PEER_1_ID },
        ]),
        listUsers: vi.fn(async () => [{ id: PEER_1_ID, name: "Gizli", surname: "Akran" }]),
      });

      const res = await loadMyPeriodResults(PERIOD_ID, deps);
      expect(res.ok).toBe(true);
      if (!res.ok) return;

      const competency = res.data.competencies[0];
      expect(competency.relations.find((r) => r.relation === "teammate")).toEqual({
        relation: "teammate",
        status: "scored",
        score: 2.5,
        raterCount,
        raters: [],
      });
      expect(competency.comments).toEqual([
        { relation: "teammate", raterName: null, kind: "unspecified", texts: ["Tek akranın yorumu"] },
      ]);

      // Anonimlik: akran kimliği hiç aranmaz ve çıktıda yoktur.
      expect(deps.listUsers).not.toHaveBeenCalled();
      const serialized = JSON.stringify(res.data);
      expect(serialized).not.toContain(PEER_1_ID);
      expect(serialized).not.toContain("Gizli Akran");
      expect(serialized).not.toContain("rater_id");
      expect(serialized).not.toContain("raterId");

      const html = renderToStaticMarkup(createElement(MyPeriodResultsView, { data: res.data }));
      expect(html).toContain("2,5");
      expect(html).toContain("Tek akranın yorumu");
      expect(html).not.toContain("Gizli Akran");
      expect(html).not.toContain(PEER_1_ID);
      expect(html).not.toContain(SYSTEM_MESSAGES.insufficientResponses);
    },
  );

  it.each([
    ["no form (rater_count 0)", false],
    ["an old hidden flag without a score", true],
  ])("shows 'no evaluation' (not 0, not 'Yeterli yanıt yok') for a peer row with %s", async (_label, hidden) => {
    const deps = makeDetailDeps({
      listMyParticipantResults: vi.fn(async () => [
        {
          participant_id: USER_ID,
          competency_id: "c1",
          rater_type: "teammate",
          rater_id: null,
          avg_score: null,
          rater_count: 0,
          hidden_by_threshold: hidden,
        },
      ]),
      listMyComments: vi.fn(async () => []),
    });

    const res = await loadMyPeriodResults(PERIOD_ID, deps);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const peerCell = res.data.competencies[0].relations.find((r) => r.relation === "teammate");
    expect(peerCell).toMatchObject({ relation: "teammate", status: "no_evaluation", score: null });

    const html = renderToStaticMarkup(createElement(MyPeriodResultsView, { data: res.data }));
    expect(html).not.toContain(SYSTEM_MESSAGES.insufficientResponses);
  });

  it("shows self, mentor and program_team with 1 evaluator, even with an old hidden flag (AC2)", async () => {
    const deps = makeDetailDeps({
      listMyParticipantResults: vi.fn(async () => [
        {
          participant_id: USER_ID,
          competency_id: "c1",
          rater_type: "self",
          rater_id: null,
          avg_score: 3,
          rater_count: 1,
          hidden_by_threshold: true, // Rogue flag on non-peer must still not hide
        },
        {
          participant_id: USER_ID,
          competency_id: "c1",
          rater_type: "mentor",
          rater_id: null,
          avg_score: 5,
          rater_count: 1,
          hidden_by_threshold: false,
        },
        {
          participant_id: USER_ID,
          competency_id: "c1",
          rater_type: "mentor",
          rater_id: MENTOR_1_ID,
          avg_score: 5,
          rater_count: 1,
          hidden_by_threshold: false,
        },
        {
          participant_id: USER_ID,
          competency_id: "c1",
          rater_type: "program_team",
          rater_id: null,
          avg_score: 4,
          rater_count: 1,
          hidden_by_threshold: false,
        },
        {
          participant_id: USER_ID,
          competency_id: "c1",
          rater_type: "program_team",
          rater_id: PROGRAM_TEAM_ID,
          avg_score: 4,
          rater_count: 1,
          hidden_by_threshold: false,
        },
      ]),
      listMyComments: vi.fn(async () => [
        { competency_id: "c1", rater_type: "self", texts: ["Öz yorum"], rater_id: null },
        {
          competency_id: "c1",
          rater_type: "mentor",
          texts: ["Tek mentor yorumu"],
          rater_id: MENTOR_1_ID,
        },
        {
          competency_id: "c1",
          rater_type: "program_team",
          texts: ["Tek yürütücü yorumu"],
          rater_id: PROGRAM_TEAM_ID,
        },
      ]),
    });

    const res = await loadMyPeriodResults(PERIOD_ID, deps);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const cells = res.data.competencies[0].relations;
    expect(cells.find((c) => c.relation === "self")).toMatchObject({
      status: "scored",
      score: 3,
      raterCount: 1,
    });
    expect(cells.find((c) => c.relation === "mentor")).toMatchObject({
      status: "scored",
      score: 5,
      raterCount: 1,
      raters: [{ raterName: "Cem Arslan", score: 5 }],
    });
    expect(cells.find((c) => c.relation === "program_team")).toMatchObject({
      status: "scored",
      score: 4,
      raterCount: 1,
      raters: [{ raterName: "Ece Kaya", score: 4 }],
    });
    expect(res.data.competencies[0].comments).toHaveLength(3);
  });

  it("never leaks rater_id, timestamps, or member_to_* rows into the client payload (AC3, Bulgu 4)", async () => {
    const deps = makeDetailDeps({
      listMyComments: vi.fn(async () => [
        {
          competency_id: "c1",
          rater_type: "teammate",
          texts: ["Akran 1"],
          rater_id: PEER_1_ID,
        },
        {
          competency_id: "c1",
          rater_type: "teammate",
          texts: ["Akran 2"],
          rater_id: PEER_2_ID,
        },
        {
          competency_id: "c1",
          rater_type: "member_to_mentor",
          texts: ["Mentora yazılan geri bildirim"],
          rater_id: MEMBER_ID,
        },
        {
          competency_id: "c1",
          rater_type: "member_to_program_team",
          texts: ["Program ekibine yazılan geri bildirim"],
          rater_id: MEMBER_ID,
        },
        {
          competency_id: "c1",
          rater_type: "mentor",
          texts: ["Mentor 1"],
          rater_id: MENTOR_1_ID,
        },
      ]),
    });

    const res = await loadMyPeriodResults(PERIOD_ID, deps);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    // Anonymous and member_to_* IDs are never even looked up in ortak.users
    expect(deps.listUsers).toHaveBeenCalledWith([
      MENTOR_1_ID,
      MENTOR_2_ID,
      PROGRAM_TEAM_ID,
    ]);

    const serialized = JSON.stringify(res.data);
    expect(serialized).not.toContain(PEER_1_ID);
    expect(serialized).not.toContain(PEER_2_ID);
    expect(serialized).not.toContain(MEMBER_ID);
    expect(serialized).not.toContain(MENTOR_1_ID);
    expect(serialized).not.toContain(MENTOR_2_ID);
    expect(serialized).not.toContain(PROGRAM_TEAM_ID);
    expect(serialized).not.toContain("raterId");
    expect(serialized).not.toContain("rater_id");
    expect(serialized).not.toContain("Mentora yazılan geri bildirim");
    expect(serialized).not.toContain("Program ekibine yazılan geri bildirim");
  });

  it("strips anonymous rater identity and exposes no levelLabel fields in the view model", async () => {
    const deps = makeDetailDeps({
      listMyParticipantResults: vi.fn(async () => [
        {
          participant_id: USER_ID,
          competency_id: "c1",
          rater_type: "teammate",
          rater_id: PEER_1_ID,
          avg_score: 1,
          rater_count: 1,
          hidden_by_threshold: false,
        },
        {
          participant_id: USER_ID,
          competency_id: "c1",
          rater_type: "teammate",
          rater_id: null,
          avg_score: 4.2,
          rater_count: 3,
          hidden_by_threshold: false,
        },
      ]),
      listMyComments: vi.fn(async () => [
        {
          competency_id: "c1",
          rater_type: "teammate",
          texts: ["Akran yorumu"],
          rater_id: PEER_1_ID,
        },
      ]),
      listUsers: vi.fn(async () => [{ id: PEER_1_ID, name: "Gizli", surname: "Akran" }]),
    });

    const res = await loadMyPeriodResults(PERIOD_ID, deps);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(deps.listUsers).not.toHaveBeenCalled();
    const serialized = JSON.stringify(res.data);
    expect(serialized).not.toContain(PEER_1_ID);
    expect(serialized).not.toContain("Gizli Akran");
    for (const cell of res.data.competencies.flatMap((item) => item.relations)) {
      expect(cell).not.toHaveProperty("levelLabel");
    }
  });

  it("excludes rows belonging to another participant_id (defense in depth)", async () => {
    const deps = makeDetailDeps({
      listMyParticipantResults: vi.fn(async () => [
        {
          participant_id: OTHER_USER_ID,
          competency_id: "c1",
          rater_type: "teammate",
          rater_id: null,
          avg_score: 4.8,
          rater_count: 5,
          hidden_by_threshold: false,
        },
      ]),
      listMyComments: vi.fn(async () => []),
    });

    const res = await loadMyPeriodResults(PERIOD_ID, deps);
    expect(res).toEqual({
      ok: true,
      data: {
        period: { id: PERIOD_ID, title: "Sprint 4", updatedAt: null },
        competencies: [],
      },
    });
  });

  it("returns the update time of a published result changed after a correction (US 3.1.4 AC4)", async () => {
    const deps = makeDetailDeps({
      getPeriod: vi.fn(async () => ({
        id: PERIOD_ID,
        title: "Sprint 4",
        status: "closed",
        result_status: "published",
        results_updated_at: "2026-12-08T17:00:00Z",
      })),
      listMyParticipantResults: vi.fn(async () => []),
      listMyComments: vi.fn(async () => []),
    });

    const res = await loadMyPeriodResults(PERIOD_ID, deps);
    expect(res.ok && res.data.period.updatedAt).toBe("2026-12-08T17:00:00Z");
  });

  it.each(["pending", "approved"] as const)(
    "rejects unpublished periods (result_status = %s) without querying scores or comments",
    async (resultStatus) => {
      const deps = makeDetailDeps({
        getPeriod: vi.fn(async () => ({
          id: PERIOD_ID,
          title: "Sprint 4",
          status: "closed",
          result_status: resultStatus,
        })),
      });

      expect(await loadMyPeriodResults(PERIOD_ID, deps)).toEqual({
        ok: false,
        message: RESULT_MESSAGES.notPublished,
      });
      expect(deps.listMyParticipantResults).not.toHaveBeenCalled();
      expect(deps.listMyComments).not.toHaveBeenCalled();
    },
  );

  it("checks authorization first, validates period UUID, and logs unexpected errors", async () => {
    const denied = makeDetailDeps({
      authorize: vi.fn(async () => ({
        ok: false as const,
        message: AUTH_MESSAGES.notSignedIn,
      })),
    });
    expect(await loadMyPeriodResults(PERIOD_ID, denied)).toEqual({
      ok: false,
      message: AUTH_MESSAGES.notSignedIn,
    });
    expect(denied.getPeriod).not.toHaveBeenCalled();

    const invalidId = makeDetailDeps();
    expect(await loadMyPeriodResults("bad-id", invalidId)).toEqual({
      ok: false,
      message: RESULT_MESSAGES.periodNotFound,
    });

    const boom = new Error("db timeout");
    const failing = makeDetailDeps({
      listMyComments: vi.fn(async () => Promise.reject(boom)),
    });
    expect(await loadMyPeriodResults(PERIOD_ID, failing)).toEqual({
      ok: false,
      message: RESULT_MESSAGES.loadFailed,
    });
    expect(failing.logError).toHaveBeenCalledWith(boom);
  });
});

describe("loadMyPeriodResults self evaluation gap label (US 3.1.3, T3.1.3-1)", () => {
  const WEIGHTS = [
    { evaluation_type: "teammate", weight: 60 },
    { evaluation_type: "mentor", weight: 40 },
  ];

  function row(raterType: string, avgScore: number | null, raterCount: number, hidden = false) {
    return {
      participant_id: USER_ID,
      competency_id: "c1",
      rater_type: raterType,
      rater_id: null,
      avg_score: avgScore,
      rater_count: raterCount,
      hidden_by_threshold: hidden,
    };
  }

  async function labelFor(rows: unknown[], weights: unknown[] = WEIGHTS) {
    const result = await loadMyPeriodResults(
      PERIOD_ID,
      makeDetailDeps({
        listMyParticipantResults: vi.fn(async () => rows),
        listMyComments: vi.fn(async () => []),
        listTypeWeights: vi.fn(async () => weights),
      }),
    );
    if (!result.ok) throw new Error(result.message);
    return result.data.competencies[0].selfGapLabel;
  }

  it("shows the label when 3 or more peers rated (AC2, AC4)", async () => {
    // öz 5 · akran 3,5 (%60) · mentor 3,5 (%40) → fark +1,5
    expect(await labelFor([row("self", 5, 1), row("teammate", 3.5, 3), row("mentor", 3.5, 1)])).toBe("blindSpot");
    expect(await labelFor([row("self", 2, 1), row("teammate", 3.5, 4), row("mentor", 3.5, 1)])).toBe(
      "hiddenStrength",
    );
  });

  // PO, 22 Aralık 2026: akran sayısı şartı yok; 1-2 akranla da etiket hesaplanır.
  it.each([1, 2])("shows the label with %s peer(s)", async (peers) => {
    // öz 5 · akran 3,5 (%60) · mentor 3,5 (%40) → fark +1,5
    expect(await labelFor([row("self", 5, 1), row("teammate", 3.5, peers), row("mentor", 3.5, 1)])).toBe("blindSpot");
    expect(await labelFor([row("self", 2, 1), row("teammate", 3.5, peers), row("mentor", 3.5, 1)])).toBe(
      "hiddenStrength",
    );
  });

  it("uses an old peer row marked hidden_by_threshold when it has a score", async () => {
    // öz 5 · akran 3 (%60) · mentor 3 (%40) → fark +2
    expect(await labelFor([row("self", 5, 1), row("teammate", 3, 2, true), row("mentor", 3, 1)])).toBe("blindSpot");
  });

  it("shows no label when there is no peer score (0 peers), even if mentor alone would give one", async () => {
    // Taha, 22 Aralık 2026: akran puanı hiç yoksa etiket yok; yalnız mentorla etiket gösterilmez.
    expect(await labelFor([row("self", 5, 1), row("teammate", null, 0), row("mentor", 3, 1)])).toBeNull();
    expect(await labelFor([row("self", 5, 1), row("mentor", 3, 1)])).toBeNull();
    expect(await labelFor([row("self", 1, 1), row("mentor", 3, 1)])).toBeNull();
  });

  it("does not mark 0 peers as aligned when mentor alone matches the self score", async () => {
    const result = await loadMyPeriodResults(
      PERIOD_ID,
      makeDetailDeps({
        listMyParticipantResults: vi.fn(async () => [row("self", 5, 1), row("mentor", 5, 1)]),
        listMyComments: vi.fn(async () => []),
        listTypeWeights: vi.fn(async () => WEIGHTS),
      }),
    );
    if (!result.ok) throw new Error(result.message);
    expect(result.data.competencies[0]).toMatchObject({ selfGapLabel: null, selfGapAligned: false });
  });

  it("shows the label from peers alone when there is no mentor score", async () => {
    // öz 5 · akran 3 (1 akran) · mentor yok → fark +2
    expect(await labelFor([row("self", 5, 1), row("teammate", 3, 1)])).toBe("blindSpot");
    expect(await labelFor([row("self", 1, 1), row("teammate", 3, 2)])).toBe("hiddenStrength");
  });

  it("shows no label without any outside score", async () => {
    expect(await labelFor([row("self", 5, 1), row("teammate", null, 0)])).toBeNull();
  });

  it("marks a computed small gap as aligned (E1: Uyumlu)", async () => {
    const result = await loadMyPeriodResults(
      PERIOD_ID,
      makeDetailDeps({
        listMyParticipantResults: vi.fn(async () => [row("self", 5, 1), row("teammate", 5, 3), row("mentor", 5, 1)]),
        listMyComments: vi.fn(async () => []),
        listTypeWeights: vi.fn(async () => WEIGHTS),
      }),
    );
    if (!result.ok) throw new Error(result.message);
    expect(result.data.competencies[0]).toMatchObject({ selfGapLabel: null, selfGapAligned: true });
  });

  it("shows no label when the gap is below 1,0", async () => {
    expect(await labelFor([row("self", 4, 1), row("teammate", 3.5, 3), row("mentor", 3.5, 1)])).toBeNull();
  });

  it("shows no label when the participant cannot read the type weights", async () => {
    expect(await labelFor([row("self", 5, 1), row("teammate", 3, 3), row("mentor", 3, 1)], [])).toBeNull();
  });
});

describe("loadMyResultPeriods (US 3.2.2)", () => {
  it("lists only the signed-in user's published periods sorted newest first with fallback sprint/team title", async () => {
    const deps = makeListDeps();
    const res = await loadMyResultPeriods(deps);

    expect(res).toEqual({
      ok: true,
      data: [
        { id: PERIOD_2_ID, title: "Sprint 5", publishedAt: "2026-12-03T10:00:00Z" },
        { id: PERIOD_ID, title: "Sprint 4 – Alfa Ekibi", publishedAt: "2026-11-18T10:00:00Z" },
      ],
    });
    expect(deps.listPublishedPeriods).toHaveBeenCalledWith([PERIOD_ID, PERIOD_2_ID]);
  });

  it("renders the empty state message when no published periods exist yet", async () => {
    const deps = makeListDeps({
      listMyResultPeriodRows: vi.fn(async () => []),
    });
    const res = await loadMyResultPeriods(deps);
    expect(res).toEqual({ ok: true, data: [] });
    expect(deps.listPublishedPeriods).not.toHaveBeenCalled();

    const html = renderToStaticMarkup(
      createElement(MyResultsListView, { periods: [] }),
    );
    expect(html).toContain(SYSTEM_MESSAGES.resultsVisibleWhenPublished);
  });
});

describe("loadMyResultPeriods: several evaluations of one sprint (Efe, 21 Ara)", () => {
  it("titles two evaluations of the same sprint and squad with their round (also the notification title)", async () => {
    const row = { title: null, sprint_id: 1, team_id: 2, status: "closed", result_status: "published" };
    const deps = makeListDeps({
      listPublishedPeriods: vi.fn(async () => [
        { ...row, id: PERIOD_ID, ends_at: "2026-11-15T20:59:00Z", published_at: "2026-11-18T10:00:00Z", round: 1 },
        { ...row, id: PERIOD_2_ID, ends_at: "2026-12-01T20:59:00Z", published_at: "2026-12-03T10:00:00Z", round: 2 },
      ]),
    });
    const result = await loadMyResultPeriods(deps);
    if (!result.ok) throw new Error(result.message);
    expect(result.data.map((item) => item.title)).toEqual([
      "Sprint 4 – Alfa Ekibi · 2. değerlendirme",
      "Sprint 4 – Alfa Ekibi · 1. değerlendirme",
    ]);
  });
});

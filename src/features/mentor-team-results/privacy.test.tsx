import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  loadMentorTeamResults,
  type LoadMentorTeamResultsDeps,
} from "./load-mentor-team-results";
import { MentorTeamResultsView } from "./mentor-team-results-view";

const PERIOD_ID = "22222222-2222-4222-8222-222222222222";
const LEAKED_PARTICIPANT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LEAKED_RATER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const LEAKED_EMAIL = "gizli.katilimci@example.com";
const LEAKED_NAME = "Gizli Katılımcı";
const LEAKED_TIMESTAMP = "2026-12-11T14:22:00Z";

function makeLeakyDeps(overrides: Partial<LoadMentorTeamResultsDeps> = {}): LoadMentorTeamResultsDeps {
  return {
    authorize: vi.fn(async () => ({ ok: true as const })),
    recordScopeDenied: vi.fn(async () => {}),
    listMentorTeamPeriods: vi.fn(async () => [
      {
        period_id: PERIOD_ID,
        sprint_id: 2,
        team_id: 10,
        published_at: "2026-12-10T10:00:00Z",
        participant_id: LEAKED_PARTICIPANT_ID,
        rater_id: LEAKED_RATER_ID,
        user_id: LEAKED_PARTICIPANT_ID,
        email: LEAKED_EMAIL,
        name: LEAKED_NAME,
      },
    ]),
    listSprints: vi.fn(async () => [{ id: 2, name: "Sprint 2", starts_on: "2026-11-15" }]),
    listTeams: vi.fn(async () => [{ id: 10, name: "Squad Alfa" }]),
    getMentorTeamScores: vi.fn(async () => [
      {
        competency_id: null,
        rater_type: null,
        score: 4.1,
        participant_count: 4,
        participant_id: LEAKED_PARTICIPANT_ID,
        rater_id: LEAKED_RATER_ID,
        email: LEAKED_EMAIL,
        created_at: LEAKED_TIMESTAMP,
      },
      {
        competency_id: null,
        rater_type: "self",
        score: 4.3,
        participant_count: 4,
        user_id: LEAKED_PARTICIPANT_ID,
      },
      {
        competency_id: null,
        rater_type: "teammate",
        score: null,
        participant_count: 0,
        rater_id: LEAKED_RATER_ID,
        completed_at: LEAKED_TIMESTAMP,
      },
      {
        competency_id: null,
        rater_type: "mentor",
        score: 4.0,
        participant_count: 4,
      },
      // Kapsam dışı ilişkiler (program_team, member_to_*) modele ve ekrana girmez.
      {
        competency_id: null,
        rater_type: "program_team",
        score: 4.9,
        participant_count: 4,
      },
      {
        competency_id: "c1",
        rater_type: "program_team",
        score: 4.8,
        participant_count: 4,
      },
      {
        competency_id: "c1",
        rater_type: "member_to_mentor",
        score: 5.0,
        participant_count: 4,
      },
      // Akran eşiği nedeniyle gizli yetkinlik: listede kalır ama akran hücresi null ("—"), 0 değil.
      {
        competency_id: "c1",
        rater_type: null,
        score: 4.1,
        participant_count: 4,
        name: LEAKED_NAME,
      },
      {
        competency_id: "c1",
        rater_type: "self",
        score: 4.2,
        participant_count: 4,
      },
      {
        competency_id: "c1",
        rater_type: "teammate",
        score: null,
        participant_count: 0,
        ratee_id: LEAKED_PARTICIPANT_ID,
      },
      {
        competency_id: "c1",
        rater_type: "mentor",
        score: 4.0,
        participant_count: 4,
      },
    ]),
    listCompetencies: vi.fn(async () => [{ id: "c1", name: "İletişim" }]),
    logError: vi.fn(),
    ...overrides,
  };
}

describe("mentor team results privacy & leak prevention (T6.1.1-02)", () => {
  it("RPC satırlarındaki fazladan kimlik ve zaman alanlarını modele ve HTML'e sızdırmaz", async () => {
    const result = await loadMentorTeamResults(PERIOD_ID, makeLeakyDeps());

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const serialized = JSON.stringify(result.data);
    const html = renderToStaticMarkup(<MentorTeamResultsView data={result.data} />);

    for (const secret of [
      LEAKED_PARTICIPANT_ID,
      LEAKED_RATER_ID,
      LEAKED_EMAIL,
      LEAKED_NAME,
      LEAKED_TIMESTAMP,
      "participant_id",
      "rater_id",
      "ratee_id",
      "user_id",
      "email",
      "created_at",
      "completed_at",
      "program_team",
      "member_to_mentor",
    ]) {
      expect(serialized).not.toContain(secret);
      expect(html).not.toContain(secret);
    }

    expect(html).not.toContain("<time");
  });

  it("puanı olmayan akran tür ve yetkinlik hücrelerini sıfır yapmadan null ve — olarak gösterir", async () => {
    const result = await loadMentorTeamResults(PERIOD_ID, makeLeakyDeps());

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.view?.byType.teammate).toEqual({ score: null, participantCount: 0 });
    expect(result.data.view?.competencies).toHaveLength(1);
    expect(result.data.view?.competencies[0]?.teammate).toEqual({ score: null, participantCount: 0 });

    const html = renderToStaticMarkup(<MentorTeamResultsView data={result.data} />);
    // Akran kartı ve İletişim akran hücresi "—" gösterir; 0,0 yazılmaz.
    expect(html.match(/—/g)).toHaveLength(2);
    expect(html).not.toMatch(/>0,0</);
    // Değerlendirici sayısı şartı kalktı (PO, 22 Aralık 2026): eşik notu ve kilitli "Gizli" hücresi yok.
    expect(html).toContain("Puanı olmayan değerlendirme sıfır sayılmaz.");
    expect(html).not.toContain("3 ve üzeri");
    expect(html).not.toMatch(/[Ee]şik/);
    // Kapsam dışı program_team (4,9 / 4,8) ve member_to_mentor (5,0) ekranda görünmez.
    expect(html).not.toContain("4,9");
    expect(html).not.toContain("4,8");
    expect(html).not.toContain("5,0");
  });
});

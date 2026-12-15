import { describe, expect, it } from "vitest";

import {
  buildMentorTeamView,
  type MentorTeamScoreRow,
  UNNAMED_COMPETENCY,
} from "./mentor-team-scores";

const C_ILETISIM = "00000000-0000-4000-8000-0000000000c1";
const C_CALISMA = "00000000-0000-4000-8000-0000000000c2";
const C_OGRENME = "00000000-0000-4000-8000-0000000000c3";

const NAMES = new Map([
  [C_ILETISIM, "İletişim"],
  [C_CALISMA, "Çalışma disiplini"],
  [C_OGRENME, "Öğrenme"],
]);

function row(
  competency_id: string | null,
  rater_type: MentorTeamScoreRow["rater_type"],
  score: number | null,
  participant_count: number,
): MentorTeamScoreRow {
  return { competency_id, rater_type, score, participant_count };
}

const EMPTY = { score: null, participantCount: 0 };

describe("buildMentorTeamView", () => {
  it("maps the four row kinds to overall, per-type and competency cells", () => {
    const view = buildMentorTeamView(
      [
        row(null, null, 3.8, 4),
        row(null, "self", 4.1, 4),
        row(null, "teammate", 3.6, 3),
        row(null, "mentor", 3.9, 4),
        row(C_ILETISIM, null, 3.75, 4),
        row(C_ILETISIM, "self", 4, 4),
        row(C_ILETISIM, "teammate", 3.5, 3),
        row(C_ILETISIM, "mentor", 3.8, 4),
      ],
      NAMES,
    );

    expect(view).toEqual({
      overall: { score: 3.8, participantCount: 4 },
      byType: {
        self: { score: 4.1, participantCount: 4 },
        teammate: { score: 3.6, participantCount: 3 },
        mentor: { score: 3.9, participantCount: 4 },
      },
      competencies: [
        {
          id: C_ILETISIM,
          name: "İletişim",
          score: { score: 3.75, participantCount: 4 },
          self: { score: 4, participantCount: 4 },
          teammate: { score: 3.5, participantCount: 3 },
          mentor: { score: 3.8, participantCount: 4 },
        },
      ],
    });
  });

  it("shows a missing row or a null score as no score, never 0", () => {
    const view = buildMentorTeamView(
      [
        // Overall could not be computed: the count given with a null score is not shown.
        row(null, null, null, 2),
        row(null, "self", 4, 2),
        // Peer hidden for the whole team (3-rater rule): no score.
        row(null, "teammate", null, 0),
        // A competency hidden entirely still shows up, with empty cells.
        row(C_OGRENME, null, null, 0),
        row(C_OGRENME, "teammate", null, 0),
        row(C_CALISMA, "self", 0, 2),
      ],
      NAMES,
    );

    expect(view.overall).toEqual(EMPTY);
    expect(view.byType).toEqual({ self: { score: 4, participantCount: 2 }, teammate: EMPTY, mentor: EMPTY });

    const ogrenme = view.competencies.find((c) => c.id === C_OGRENME);
    expect(ogrenme).toEqual({ id: C_OGRENME, name: "Öğrenme", score: EMPTY, self: EMPTY, teammate: EMPTY, mentor: EMPTY });

    // A real 0 from the database stays 0 (it is a score, not a missing one).
    const calisma = view.competencies.find((c) => c.id === C_CALISMA);
    expect(calisma?.self).toEqual({ score: 0, participantCount: 2 });
    expect(calisma?.score).toEqual(EMPTY);
  });

  it("returns an all-empty view for no rows", () => {
    expect(buildMentorTeamView([], NAMES)).toEqual({
      overall: EMPTY,
      byType: { self: EMPTY, teammate: EMPTY, mentor: EMPTY },
      competencies: [],
    });
  });

  it("ignores relations that are not on this page (program_team, member_to_*)", () => {
    const rows = [
      row(null, "program_team" as MentorTeamScoreRow["rater_type"], 2, 1),
      row(C_ILETISIM, "program_team" as MentorTeamScoreRow["rater_type"], 1, 1),
      row(C_OGRENME, "member_to_mentor" as MentorTeamScoreRow["rater_type"], 5, 1),
      row(C_ILETISIM, "self", 4, 3),
    ];

    const view = buildMentorTeamView(rows, NAMES);

    expect(view.overall).toEqual(EMPTY);
    expect(view.byType).toEqual({ self: EMPTY, teammate: EMPTY, mentor: EMPTY });
    // Öğrenme had only an ignored row, so it is not listed.
    expect(view.competencies.map((c) => c.id)).toEqual([C_ILETISIM]);
    expect(view.competencies[0]).toMatchObject({ score: EMPTY, self: { score: 4, participantCount: 3 } });
  });

  it("sorts competencies by name in Turkish order; an unnamed one is shown as 'Yetkinlik'", () => {
    const unnamed = "00000000-0000-4000-8000-0000000000c9";
    const view = buildMentorTeamView(
      [
        row(C_OGRENME, null, 3, 1),
        row(unnamed, null, 3, 1),
        row(C_ILETISIM, null, 3, 1),
        row(C_CALISMA, null, 3, 1),
      ],
      NAMES,
    );

    // Turkish order: Ç after C, İ after I, Ö after O; "Yetkinlik" last.
    expect(view.competencies.map((c) => c.name)).toEqual([
      "Çalışma disiplini",
      "İletişim",
      "Öğrenme",
      UNNAMED_COMPETENCY,
    ]);
  });

  it("keeps the first row when a pair comes twice and ignores a bad count", () => {
    const view = buildMentorTeamView(
      [row(null, null, 3.5, 4), row(null, null, 1, 9), row(null, "self", 4, Number.NaN)],
      NAMES,
    );

    expect(view.overall).toEqual({ score: 3.5, participantCount: 4 });
    expect(view.byType.self).toEqual({ score: 4, participantCount: 0 });
  });
});

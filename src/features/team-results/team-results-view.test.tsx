import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { TEAM_RESULTS_MESSAGES, type TeamResultsPageData } from "./load-team-results";
import { TeamResultsView } from "./team-results-view";

const data: TeamResultsPageData = {
  sprints: [
    { id: 2, name: "Sprint 2" },
    { id: 1, name: "Sprint 1" },
  ],
  selectedSprint: { id: 2, name: "Sprint 2" },
  teams: [
    {
      periodId: "p1",
      teamId: 10,
      teamName: "Squad Alfa",
      overall: 3.84,
      competencies: [
        {
          competencyId: "c1",
          name: "İletişim",
          relations: [
            { relation: "self", score: 4.25, participantCount: 2 },
            { relation: "teammate", score: null, participantCount: 0 },
            { relation: "mentor", score: 3, participantCount: 1 },
            { relation: "program_team", score: null, participantCount: 0 },
          ],
        },
      ],
    },
    { periodId: "p2", teamId: 20, teamName: "Squad Beta", overall: null, competencies: [] },
  ],
};

describe("TeamResultsView", () => {
  it("ekip genel puanını, yetkinlik puanlarını ve sprint seçimini gösterir (AC2, AC3)", () => {
    const html = renderToStaticMarkup(<TeamResultsView data={data} />);

    expect(html).toContain("Squad Alfa");
    expect(html).toContain("3,8");
    expect(html).toContain("İletişim");
    expect(html).toContain("4,3");
    expect(html).toContain("Akran");
    expect(html).toContain('name="sprint"');
    expect(html).toContain('<option value="2" selected="">Sprint 2</option>');
    expect(html).toContain('<option value="1">Sprint 1</option>');
  });

  it("hesaplanamayan puanda sıfır yerine \"Hesaplanamadı\" yazar (AC5)", () => {
    const html = renderToStaticMarkup(<TeamResultsView data={data} />);

    // Alfa'da iki boş ilişki + Beta'nın genel puanı.
    expect(html.match(/Hesaplanamadı/g)).toHaveLength(3);
    expect(html).not.toMatch(/>0,0</);
    expect(html).toContain("Bu ekip için yetkinlik sonucu yok.");
  });

  it("yayımlanmış sonuç yoksa bilgi mesajı gösterir", () => {
    const html = renderToStaticMarkup(
      <TeamResultsView data={{ sprints: [], selectedSprint: null, teams: [] }} />,
    );

    expect(html).toContain(TEAM_RESULTS_MESSAGES.noPublished);
    expect(html).not.toContain("<form");
  });
});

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
      periodLabel: null,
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
    { periodId: "p2", teamId: 20, teamName: "Squad Beta", periodLabel: null, overall: null, competencies: [] },
  ],
  programOverview: {
    teamCount: 5,
    publishedTeamCount: 3,
    overall: { average: 3.456, count: 12 },
    competencies: [
      { competencyId: "c1", name: "İletişim", average: 3.9, count: 12 },
      { competencyId: "c2", name: "Ekip çalışması", average: null, count: 0 },
    ],
  },
};

describe("TeamResultsView", () => {
  it("ekip genel puanını, yetkinlik puanlarını ve sprint seçimini gösterir (AC2, AC3)", () => {
    const html = renderToStaticMarkup(<TeamResultsView data={data} />);

    expect(html).toContain("Squad Alfa");
    expect(html).toContain("3,8");
    expect(html).toContain("İletişim");
    expect(html).toContain("4,3");
    expect(html).toContain("Akran (1–5)");
    expect(html).toContain("Mentor → Üye (1–5)");
    expect(html).toContain("Genel puan (1–5)");
    // Sprint seçimi çiplerle: her çip formu kendi sprintiyle gönderir, seçili olan aria-pressed taşır.
    expect(html).toMatch(/<button type="submit"[^>]*aria-pressed="true"[^>]*value="2" name="sprint">Sprint 2<\/button>/);
    expect(html).toMatch(/<button type="submit"[^>]*aria-pressed="false"[^>]*value="1" name="sprint">Sprint 1<\/button>/);
  });

  it("hesaplanamayan puanda sıfır yerine \"Hesaplanamadı\" yazar (AC5)", () => {
    const html = renderToStaticMarkup(<TeamResultsView data={data} />);

    // Alfa'da iki boş ilişki + Beta'nın genel puanı + Program Geneli'nde boş yetkinlik.
    expect(html.match(/Hesaplanamadı/g)).toHaveLength(4);
    expect(html).not.toMatch(/>0,0</);
    expect(html).toContain("Bu ekip için yetkinlik sonucu yok.");
  });

  it("yayımlanmış sonuç yoksa bilgi mesajı gösterir", () => {
    const html = renderToStaticMarkup(
      <TeamResultsView data={{ sprints: [], selectedSprint: null, teams: [], programOverview: null }} />,
    );

    expect(html).toContain(TEAM_RESULTS_MESSAGES.noPublished);
    expect(html).toContain('data-slot="empty-state"');
    expect(html).not.toContain("<form");
  });

  it("aynı ekibin iki dönemi varsa kartta dönem adını gösterir", () => {
    const html = renderToStaticMarkup(
      <TeamResultsView
        data={{
          ...data,
          teams: [{ periodId: "p9", teamId: 10, teamName: "Squad Alfa", periodLabel: "Alfa – ilk", overall: null, competencies: [] }],
        }}
      />,
    );

    expect(html).toContain("Alfa – ilk");
  });

  it("shows the Program Geneli section above the team list with coverage (T6.3.1-02)", () => {
    const html = renderToStaticMarkup(<TeamResultsView data={data} />);

    expect(html).toContain("Program Geneli");
    expect(html).toContain("5 ekipten 3 ekibin sonuçları yayımlandı");
    expect(html).toContain("3,5");
    expect(html).toContain("3,9");
    expect(html).toContain("Hesaplanamadı");
    expect(html.indexOf("Program Geneli")).toBeLessThan(html.indexOf("Squad Alfa"));
  });
});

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
    // Sprint seçimi bağlantılarla; seçili olan aria-current taşır.
    expect(html).toMatch(/href="\?sprint=2"/);
    expect(html).toContain('aria-current="page"');
    expect(html).toMatch(/href="\?sprint=1"/);
  });

  it("hesaplanamayan puanda sıfır yerine \"Hesaplanamadı\" yazar (AC5)", () => {
    const html = renderToStaticMarkup(<TeamResultsView data={data} />);

    // Alfa'da iki boş ilişki + Beta'nın genel puanı (karşılaştırma); Program geneli "—" yazar.
    expect(html.match(/Hesaplanamadı/g)).toHaveLength(3);
    expect(html).not.toMatch(/>0,0</);
    const beta = renderToStaticMarkup(<TeamResultsView data={data} teamParam={20} />);
    expect(beta).toContain("Bu ekip için yetkinlik sonucu yok.");
  });

  it("yayımlanmış sonuç yoksa bilgi mesajı gösterir", () => {
    const html = renderToStaticMarkup(
      <TeamResultsView data={{ sprints: [], selectedSprint: null, teams: [], programOverview: null }} />,
    );

    expect(html).toContain(TEAM_RESULTS_MESSAGES.noPublished);
    expect(html).toContain('data-slot="empty-state"');
    expect(html).not.toContain('aria-label="Değerlendirme dönemi"');
  });

  it("shows the Program geneli section above the team list with coverage (T6.3.1-02)", () => {
    const html = renderToStaticMarkup(<TeamResultsView data={data} />);

    expect(html).toContain("Program geneli");
    expect(html).toMatch(/3(<!-- -->)? \/ (<!-- -->)?5(<!-- -->)? ekip yayımlandı/);
    expect(html).toContain("3,5");
    expect(html).toContain("3,9");
    // Program geneli'nde boş yetkinlik "—" yazar, "Hesaplanamadı" yazmaz.
    expect(html.slice(html.indexOf("Yetkinlik bazında"), html.indexOf("Ekip detayı"))).toContain("—");
    expect(html.slice(html.indexOf("Program geneli"), html.indexOf("Ekip karşılaştırması"))).not.toContain("Hesaplanamadı");
    expect(html.indexOf("Program geneli")).toBeLessThan(html.indexOf("Squad Alfa"));
  });

  it("ekip karşılaştırması, trend, güçlü yönler ve öz – diğerleri farkını gösterir (prototip)", () => {
    const html = renderToStaticMarkup(
      <TeamResultsView
        data={{
          ...data,
          sprintTrend: [
            { sprintId: 1, name: "Sprint 1", average: 3.2 },
            { sprintId: 2, name: "Sprint 2", average: 3.5 },
          ],
          previousSprintDelta: 0.3,
          pendingTeams: [{ teamId: 30, teamName: "Squad Gama" }],
        }}
      />,
    );

    expect(html).toContain("Ekip karşılaştırması");
    expect(html).toContain("Sprint trendi");
    expect(html).toContain("önceki sprinte göre");
    expect(html).toContain("Squad Gama");
    expect(html).toContain("Yayımlanmadı");
    expect(html).toContain("Güçlü yönler");
    expect(html).toContain("Gelişim alanları");
    // İletişim: öz 4,25, diğerleri yalnız mentor 3 → +1,3.
    expect(html).toMatch(/\+(<!-- -->)?1,3/);
  });

  it("direktöre yalnız ortalamalar ve yetkinlik × ekip haritası gösterilir (PAGES.dir)", () => {
    const html = renderToStaticMarkup(<TeamResultsView data={data} audience="director" />);

    expect(html).toContain("yalnızca <b>ortalamalar</b>");
    expect(html).toContain("Yetkinlik × ekip");
    expect(html).toContain("En yüksek ekip");
    expect(html).not.toContain("Öz – diğerleri");
    expect(html).not.toContain("Akran (1–5)");
  });

  it("shows participation next to the team score only when it is known (PAGES.dir)", () => {
    const withParticipation = renderToStaticMarkup(
      <TeamResultsView
        data={{ ...data, participationByPeriod: { p1: { raterCount: 4, percent: 92 } } }}
        audience="director"
      />,
    );
    expect(withParticipation).toMatch(/%(<!-- -->)?92(<!-- -->)? katılım · /);

    const without = renderToStaticMarkup(<TeamResultsView data={data} audience="director" />);
    expect(without).not.toContain("katılım · ");
  });

  it("renders an active PDF print button when a sprint is selected", () => {
    const html = renderToStaticMarkup(<TeamResultsView data={data} />);

    expect(html).toContain("data-print-hidden");
    expect(html).toContain("> PDF</button>");
    expect(html).not.toContain('disabled=""');
  });

  it("renders the provided programLevel card directly for both director and program audiences", () => {
    const card = (
      <section data-slot="program-level-card">
        <h3>Program seviyesi</h3>
        <p>Yetkin</p>
        <p>★★★☆</p>
      </section>
    );

    const dirHtml = renderToStaticMarkup(<TeamResultsView data={data} audience="director" programLevel={card} />);
    expect(dirHtml).toContain('data-slot="program-level-card"');
    expect(dirHtml).toContain("Yetkin");
    expect(dirHtml).toContain("★★★☆");
    // Kart tekrar bir SectionCard içine sarılmamalı (tek "Program seviyesi" başlığı).
    expect(dirHtml.match(/Program seviyesi/g)).toHaveLength(1);

    const progHtml = renderToStaticMarkup(
      <TeamResultsView
        data={data}
        audience="program"
        programLevel={card}
        programLevelLink={<a href="/program-seviyesi">Program düzeyi seviye</a>}
      />,
    );
    expect(progHtml).toContain('data-slot="program-level-card"');
    expect(progHtml).toContain("Yetkin");
    expect(progHtml).toContain("★★★☆");
    expect(progHtml).toContain('href="/program-seviyesi"');
  });
});

describe("TeamResultsView birden çok değerlendirme (Efe, 21 Ara)", () => {
  const twoRounds: TeamResultsPageData = {
    ...data,
    teams: [
      { periodId: "a1", teamId: 10, round: 1, teamName: "Squad Alfa · 1. değerlendirme", overall: 3.2, competencies: [] },
      { periodId: "a2", teamId: 10, round: 2, teamName: "Squad Alfa · 2. değerlendirme", overall: 4.1, competencies: [] },
      { periodId: "b1", teamId: 20, round: 1, teamName: "Squad Beta", overall: null, competencies: [] },
    ],
  };

  it("her değerlendirme ayrı satır; ekip seçimi bağlantısı sırayı taşır", () => {
    const html = renderToStaticMarkup(<TeamResultsView data={twoRounds} />);

    expect(html).toContain("Squad Alfa · 1. değerlendirme");
    expect(html).toContain("Squad Alfa · 2. değerlendirme");
    expect(html).toContain('href="?sprint=2&amp;ekip=10&amp;sira=2"');
    expect(html).toContain('href="?sprint=2&amp;ekip=20"');
  });

  it("?sira= ile ekibin o değerlendirmesi seçilir", () => {
    const html = renderToStaticMarkup(<TeamResultsView data={twoRounds} teamParam={10} roundParam={2} />);

    expect(html).toMatch(/aria-current="page"[^>]*href="\?sprint=2&amp;ekip=10&amp;sira=2"/);
  });
});

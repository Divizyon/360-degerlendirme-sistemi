import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { TEAM_RESULTS_MESSAGES, type TeamResultsPageData } from "./load-team-results";
import { ResultsSummarySection, resultsSubtitle } from "./results-overview-view";
import { SAMPLE_RESULTS_SUMMARY, sampleResultsSummary } from "./sample-overview";
import { parseTeamResultsTab, SAMPLE_DATA_NOTE, teamResultsHref, TeamResultsView } from "./team-results-view";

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
  it("program yetkinlik puanlarını ve sprint seçimini gösterir (AC2, AC3)", () => {
    const html = renderToStaticMarkup(<TeamResultsView data={data} />);

    expect(html).toContain("İletişim");
    // Sprint seçimi bağlantılarla; seçili olan aria-current taşır.
    expect(html).toMatch(/href="\?sprint=2"/);
    expect(html).toContain('aria-current="page"');
    expect(html).toMatch(/href="\?sprint=1"/);
  });

  it("Ekip detayı bölümü yok; kişiler kartı Kişiler sekmesinde gösterilir (Efe, 21-22 Ara)", () => {
    const html = renderToStaticMarkup(
      <TeamResultsView data={data} tab="people" people={<section data-slot="sprint-people">Sprintin kişileri</section>} />,
    );

    expect(html).not.toContain("Ekip detayı");
    expect(html).not.toContain("Değerlendiren gruplarına göre");
    expect(html).not.toContain("Akran (1–5)");
    expect(html).not.toMatch(/>0,0</);
    expect(html).toContain('data-slot="sprint-people"');
    // Kişiler sekmesinde genel bakış kartları yok.
    expect(html).not.toContain("Program geneli");
    // Direktöre kişiler kartı verilse ve sekme istense bile gösterilmez; sekme çubuğu da yok.
    const director = renderToStaticMarkup(
      <TeamResultsView data={data} audience="director" tab="people" people={<section data-slot="sprint-people" />} />,
    );
    expect(director).not.toContain('data-slot="sprint-people"');
    expect(director).not.toContain("Sonuçlar bölümleri");
    expect(director).toContain("Program geneli");
  });

  it("başlığın altında açıklama satırı yok, bilgi ikonu kalır (Efe, 22 Ara)", () => {
    for (const audience of ["program", "director"] as const) {
      const html = renderToStaticMarkup(<TeamResultsView data={data} audience={audience} />);
      expect(html).not.toContain("Yayımlanmış ekiplerin");
      expect(html).toMatch(/<h1[^>]*>Sprint sonuçları<span[^>]*title="[^"]+"/);
    }
  });

  it("hideSprintSwitch: başlıkta sprint seçici yok, PDF ve program seviyesi bağlantısı kalır (Efe, 22 Ara)", () => {
    const shown = renderToStaticMarkup(<TeamResultsView data={data} />);
    const hidden = renderToStaticMarkup(
      <TeamResultsView data={data} hideSprintSwitch programLevelLink={<a href="/program-seviyesi">Program seviyesi belirleme</a>} />,
    );
    const switchMarker = 'href="?sprint=1"';
    expect(shown).toContain(switchMarker);
    expect(hidden).not.toContain(switchMarker);
    expect(hidden).toContain("PDF");
    expect(hidden).toContain('href="/program-seviyesi"');
  });

  it("Aktarım butonu program ekibi başlığında, direktörde yok (Efe, 22 Ara)", () => {
    const link = <span data-slot="imports-link">Aktarım</span>;
    expect(renderToStaticMarkup(<TeamResultsView data={data} importsLink={link} />)).toContain("imports-link");
    expect(renderToStaticMarkup(<TeamResultsView data={data} audience="director" importsLink={link} />)).not.toContain("imports-link");
  });

  it("sekmeler: Genel bakış varsayılan; bağlantılar sprinti, sprint seçici sekmeyi korur (Efe, 22 Ara)", () => {
    const overview = renderToStaticMarkup(
      <TeamResultsView data={data} people={<section data-slot="sprint-people" />} />,
    );
    expect(overview).toContain('aria-label="Sonuçlar bölümleri"');
    expect(overview).toMatch(/aria-current="page" class="[^"]*" href="\?sprint=2">Genel bakış</);
    expect(overview).toContain('href="?sprint=2&amp;sekme=kisiler">Kişiler<');
    expect(overview).toContain("Program geneli");
    expect(overview).not.toContain('data-slot="sprint-people"');

    const people = renderToStaticMarkup(<TeamResultsView data={data} tab="people" people={<section />} />);
    expect(people).toMatch(/href="\?sprint=1&amp;sekme=kisiler"/);
    expect(teamResultsHref(5)).toBe("?sprint=5");
    expect(teamResultsHref(5, "people")).toBe("?sprint=5&sekme=kisiler");
    expect(teamResultsHref({ iterationId: 97, sprintId: 5, teamId: 20 }, "people")).toBe(
      "?iterasyon=97&sprint=5&ekip=20&sekme=kisiler",
    );
    expect(teamResultsHref({ sprintId: 5, iterationId: null, teamId: null })).toBe("?sprint=5");
    // Ekip seçiliyken sekme ve sprint bağlantıları dönemi ve ekibi korur.
    const scoped = renderToStaticMarkup(
      <TeamResultsView data={{ ...data, iterationId: 97, selectedTeamId: 20 }} people={<section />} />,
    );
    expect(scoped).toContain('href="?iterasyon=97&amp;sprint=2&amp;ekip=20&amp;sekme=kisiler">Kişiler<');
    expect(parseTeamResultsTab("kisiler")).toBe("people");
    expect(parseTeamResultsTab(["x"])).toBe("overview");
  });

  it("yayımlanmış sonuç yoksa bilgi mesajı gösterir", () => {
    const html = renderToStaticMarkup(
      <TeamResultsView data={{ sprints: [], selectedSprint: null, teams: [], programOverview: null }} />,
    );

    expect(html).toContain(TEAM_RESULTS_MESSAGES.noPublished);
    expect(html).toContain('data-slot="empty-state"');
    expect(html).toMatch(/<h1[^>]*>Sprint sonuçları</);
    expect(html).not.toContain('aria-label="Değerlendirme dönemi"');
  });

  it("shows the Program geneli section above the team list with coverage (T6.3.1-02)", () => {
    const html = renderToStaticMarkup(<TeamResultsView data={data} />);

    expect(html).toContain("Program geneli");
    expect(html).toMatch(/3(<!-- -->)? \/ (<!-- -->)?5(<!-- -->)? ekip yayımlandı/);
    expect(html).toContain("3,5");
    expect(html).toContain("3,9");
    // Program geneli'nde boş yetkinlik "—" yazar, "Hesaplanamadı" yazmaz.
    expect(html.slice(html.indexOf("Yetkinlik bazında"))).toContain("—");
    expect(html.slice(html.indexOf("Program geneli"), html.indexOf("Program seviyesi"))).not.toContain("Hesaplanamadı");
  });

  it("sprint karşılaştırması, önceki sprint farkı ve güçlü yönleri gösterir (prototip)", () => {
    const html = renderToStaticMarkup(
      <TeamResultsView
        data={{
          ...data,
          previousSprintDelta: 0.3,
          sprintComparison: {
            rows: [
              { sprintId: 1, name: "Sprint 1", average: 3.2, percent: 90 },
              { sprintId: 3, name: "Sprint 3", average: null, percent: null },
            ],
            programAverage: 3.2,
          },
        }}
      />,
    );

    // Efe (21 Ara): "Ekip karşılaştırması" kalktı, yerinde aynı kalıpta sprint satırları.
    expect(html).not.toContain("Ekip karşılaştırması");
    expect(html).toContain("Sprint karşılaştırması");
    expect(html).toMatch(/%(<!-- -->)?90(<!-- -->)? katılım · /);
    expect(html).toContain("Sprint 3");
    expect(html).toContain('title="Program ortalaması: 3,2"');
    // Efe (21 Ara): Sprint trendi kartı kalktı; fark Program geneli kartında kalır.
    expect(html).not.toContain("Sprint trendi");
    expect(html).toContain("önceki sprinte göre");
    expect(html).toContain("Güçlü yönler");
    expect(html).toContain("Gelişim alanları");
  });

  it("direktöre yalnız ortalamalar ve yetkinlik × ekip haritası gösterilir (PAGES.dir)", () => {
    const html = renderToStaticMarkup(<TeamResultsView data={data} audience="director" />);

    expect(html).toContain("yalnızca <b>ortalamalar</b>");
    expect(html).toContain("Yetkinlik × ekip");
    // Efe (21 Ara): iki görünüm aynı ızgara; "En yüksek ekip" kartı kalktı.
    expect(html).not.toContain("En yüksek ekip");
    expect(html).not.toContain("Öz – diğerleri");
    expect(html).not.toContain("Akran (1–5)");
  });

  it("shows participation next to the sprint score only when it is known (PAGES.dir)", () => {
    const withParticipation = renderToStaticMarkup(
      <TeamResultsView
        data={{
          ...data,
          sprintComparison: { rows: [{ sprintId: 2, name: "Sprint 2", average: 3.8, percent: 92 }], programAverage: 3.8 },
        }}
        audience="director"
      />,
    );
    expect(withParticipation).toContain("Sprint karşılaştırması");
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

  it("086: başlık altında gri alt yazı, sağda Dönem seçici ve turuncu PDF olarak indir; özet sekmelerin üstünde", () => {
    for (const audience of ["program", "director"] as const) {
      const html = renderToStaticMarkup(
        <TeamResultsView
          data={data}
          audience={audience}
          hideSprintSwitch
          subtitle="360° Değerlendirme · 4 sprint, 23 kişi"
          periodSelect={<div data-slot="period-select-test">Dönem</div>}
          overview={<section data-slot="summary-test">Özet</section>}
        />,
      );
      expect(html).toMatch(/<\/h1><p[^>]*text-\[var\(--text-secondary\)\][^>]*>360° Değerlendirme · 4 sprint, 23 kişi<\/p>/);
      expect(html).toContain('data-slot="period-select-test"');
      expect(html).toContain("PDF olarak indir");
      expect(html.indexOf('data-slot="period-select-test"')).toBeLessThan(html.indexOf("PDF olarak indir"));
      expect(html).not.toContain("Örnek veri");
      const summaryAt = html.indexOf('data-slot="summary-test"');
      expect(summaryAt).toBeGreaterThan(html.indexOf("</h1>"));
      if (audience === "program") expect(summaryAt).toBeLessThan(html.indexOf('aria-label="Sonuçlar bölümleri"'));
    }
  });

  it("086: boş durumda başlık satırı ve Dönem seçici yine görünür, PDF butonu yok", () => {
    const html = renderToStaticMarkup(
      <TeamResultsView
        data={{ sprints: [], selectedSprint: null, teams: [], programOverview: null }}
        subtitle="360° Değerlendirme"
        periodSelect={<div data-slot="period-select-test">Dönem</div>}
      />,
    );
    expect(html).toContain("Gösterilecek ekip sonucu yok");
    expect(html).toContain("360° Değerlendirme");
    expect(html).toContain('data-slot="period-select-test"');
    expect(html).not.toContain("PDF olarak indir");
    expect(html).not.toContain("Örnek veri");
  });

  it("086: yayımlanmış sonuç yokken örnek özet, başlıkta Örnek veri rozetiyle gösterilir", () => {
    const summary = sampleResultsSummary([{ id: 51, name: "Marketplace", iterationId: 9 }], { canOpenSprintPage: true });
    const html = renderToStaticMarkup(
      <TeamResultsView
        data={{ sprints: [], selectedSprint: null, teams: [], programOverview: null }}
        subtitle={resultsSubtitle(summary)}
        overview={<ResultsSummarySection model={summary} />}
        sampleData
      />,
    );
    const title = html.slice(html.indexOf("<h1"), html.indexOf("</h1>"));
    expect(title).toMatch(/^<h1[^>]*>Sprint sonuçları</);
    expect(title).toContain('data-slot="sample-data-badge"');
    expect(title).toContain("Örnek veri");
    expect(html).toContain("360° Değerlendirme · 4 sprint, 23 kişi");
    expect(html).toContain("Üç sprint yükseldi, Günlük geriledi");
    expect(html).toContain("4,15");
    expect(html).not.toContain("Gösterilecek ekip sonucu yok");
    // Başlığın altında görünür açıklama (yalnız rozetin title'ında kalmaz), özetten önce.
    expect(html).toMatch(new RegExp(`<p role="status"[^>]*>${SAMPLE_DATA_NOTE}</p>`));
    expect(html.indexOf(SAMPLE_DATA_NOTE, html.indexOf("</h1>"))).toBeLessThan(html.indexOf("Üç sprint yükseldi"));
    // Sütunlar ve "Sprint detayı →" örnek sprint detayına bağlanır (088), kapsamdaki gerçek sprintten bağımsız.
    const columns = html.slice(html.indexOf('aria-label="Sprintler"'));
    expect(columns).toContain("Sprint ayrıntısını aç");
    expect(columns).toContain('href="/sonuclar/ekipler/sprint/ornek-marketplace"');
    expect(html.match(/<a [^>]*>Sprint detayı →<\/a>/g)).toHaveLength(4);
    expect(html).not.toContain('href="/donemler');
  });

  it("086: gerçek veride örnek açıklaması yok; ?sprint= yoksa alt bölümün başında Son sprint", () => {
    for (const audience of ["program", "director"] as const) {
      const html = renderToStaticMarkup(
        <TeamResultsView
          data={data}
          audience={audience}
          overview={<section data-slot="summary-test">Özet</section>}
          latestSprintName="Sprint 2"
        />,
      );
      expect(html).not.toContain(SAMPLE_DATA_NOTE);
      expect(html).toMatch(/Son sprint: <b[^>]*>Sprint 2<\/b>/);
      const labelAt = html.indexOf('data-slot="latest-sprint-label"');
      expect(labelAt).toBeGreaterThan(html.indexOf('data-slot="summary-test"'));
      expect(labelAt).toBeLessThan(html.indexOf("Program geneli"));
    }
    const explicit = renderToStaticMarkup(<TeamResultsView data={data} />);
    expect(explicit).not.toContain("Son sprint:");
  });

  it("086: gerçek veride Örnek veri rozeti yok", () => {
    const html = renderToStaticMarkup(
      <TeamResultsView data={data} overview={<ResultsSummarySection model={SAMPLE_RESULTS_SUMMARY} />} />,
    );
    expect(html).toMatch(/<h1[^>]*>Sprint sonuçları</);
    expect(html).not.toContain("Örnek veri");
    expect(html).not.toContain('data-slot="sample-data-badge"');
  });
});

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  MENTOR_TEAM_RESULTS_MESSAGES,
  type MentorTeamResultsPageData,
} from "./load-mentor-team-results";
import { MentorTeamResultsView } from "./mentor-team-results-view";

const fullData: MentorTeamResultsPageData = {
  periods: [
    { id: "p2", label: "Sprint 2 · Squad Alfa" },
    { id: "p1", label: "Sprint 1 · Squad Alfa" },
  ],
  selectedPeriod: { id: "p2", label: "Sprint 2 · Squad Alfa" },
  view: {
    overall: { score: 4.15, participantCount: 5 },
    byType: {
      self: { score: 4.3, participantCount: 5 },
      teammate: { score: 3.9, participantCount: 4 },
      mentor: { score: 4.2, participantCount: 5 },
    },
    competencies: [
      {
        id: "c1",
        name: "Geri bildirim",
        score: { score: 4.4, participantCount: 5 },
        self: { score: 4.5, participantCount: 5 },
        teammate: { score: 4.1, participantCount: 4 },
        mentor: { score: 4.6, participantCount: 5 },
      },
      {
        id: "c2",
        name: "İletişim",
        score: { score: null, participantCount: 0 },
        self: { score: 3.8, participantCount: 5 },
        teammate: { score: null, participantCount: 0 },
        mentor: { score: 4.0, participantCount: 5 },
      },
    ],
  },
};

describe("MentorTeamResultsView", () => {
  it("dönem çiplerini, genel puanı, Öz/Akran/Mentor kartlarını, yetkinlik tablosunu ve akran notunu gösterir", () => {
    const html = renderToStaticMarkup(<MentorTeamResultsView data={fullData} />);

    expect(html).toContain("Sprint 2 · Squad Alfa");
    expect(html).toContain("Ekip ortalaması (1–5)");
    expect(html).toContain("4,2");
    expect(html).toContain(">Öz<");
    expect(html).toContain("4,3");
    expect(html).toContain(">Akran<");
    expect(html).toContain("3,9");
    expect(html).not.toContain("Mentor (sen)");
    expect(html).toContain("Geri bildirim");
    expect(html).toContain("4,4");
    expect(html).toContain("İletişim");
    expect(html).toContain("—");
    expect(html).not.toMatch(/>0,0</);
    // Değerlendirici sayısı şartı kalktı (PO, 22 Aralık 2026): eşik notu ve kilitli "Gizli" hücresi yok.
    expect(html).toContain("Puanı olmayan değerlendirme sıfır sayılmaz.");
    expect(html).not.toContain("3 ve üzeri");
    expect(html).not.toMatch(/[Ee]şik/);

    // Dönem seçimi ortak açılır seçimle; seçili dönem işaretli, diğeri ?donem= bağlantısı.
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toMatch(/<a href="\?donem=p2" aria-current="page"[^>]*>Sprint 2 · Squad Alfa/);
    expect(html).toMatch(/<a href="\?donem=p1" class="underline">Sprint 1 · Squad Alfa/);
  });

  it("hiç yayımlanmış dönem yoksa boş durum gösterir", () => {
    const html = renderToStaticMarkup(
      <MentorTeamResultsView
        data={{
          periods: [],
          selectedPeriod: null,
          view: null,
        }}
      />,
    );

    expect(html).toContain("Gösterilecek ekip sonucu yok");
    expect(html).toContain(MENTOR_TEAM_RESULTS_MESSAGES.noPublishedPeriods);
  });

  it("puanı hesaplanamayan genel/tür kartlarında sıfır yerine — gösterir", () => {
    const html = renderToStaticMarkup(
      <MentorTeamResultsView
        data={{
          periods: [{ id: "p2", label: "Sprint 2 · Squad Alfa" }],
          selectedPeriod: { id: "p2", label: "Sprint 2 · Squad Alfa" },
          view: {
            overall: { score: null, participantCount: 0 },
            byType: {
              self: { score: null, participantCount: 0 },
              teammate: { score: null, participantCount: 0 },
              mentor: { score: null, participantCount: 0 },
            },
            competencies: [],
          },
        }}
      />,
    );

    // 4 KPI kartı (ekip ortalaması, üye, kör nokta, gizli güç) + ekip satırında genel, öz, akran, mentor, öz farkı.
    expect(html.match(/—/g)).toHaveLength(9);
    expect(html).not.toMatch(/>0,0</);
    expect(html).toContain("Bu dönem için yetkinlik sonucu yok.");
  });
});

describe("MentorTeamResultsView — üye satırları", () => {
  it("üye varsa üye tablosunu ve üye sayılarını gösterir", async () => {
    const { buildMemberRow } = await import("./member-rows");
    const member = buildMemberRow(
      { id: "u1", name: "Ada Yıldız" },
      [
        { evaluation_type: null, score: 3.6, hidden: false },
        { evaluation_type: "self", score: 4.6, hidden: false },
        { evaluation_type: "teammate", score: 3.4, hidden: false },
        { evaluation_type: "mentor", score: 3.4, hidden: false },
      ],
      [{ competency_id: "c1", rater_type: "teammate", avg_score: 3.4, rater_count: 3 }],
      new Map([["c1", "Geri bildirim"]]),
    );
    const html = renderToStaticMarkup(<MentorTeamResultsView data={{ ...fullData, members: [member] }} />);
    expect(html).toContain("Ada Yıldız");
    expect(html).toContain("Kör nokta · +1,2");
    expect(html).not.toContain("Üye bazlı sonuç");
  });

  it("üye verisi okunamadıysa ekip ortalamasıyla açılır ve bunu söyler", () => {
    const html = renderToStaticMarkup(<MentorTeamResultsView data={{ ...fullData, members: null }} />);
    expect(html).toContain("Üye bazlı sonuçlar okunamadı");
  });
});

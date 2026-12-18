import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/inventory-progress-charts", () => ({
  ScorePairChart: () => null,
  GapChart: () => null,
}));

import { buildMyInventoryProgress } from "./my-inventory-progress";
import { MyInventoryProgressView } from "./my-inventory-progress-view";
import type { MyAnswerChangeRow, MyInventoryGroup } from "./my-inventory-progress";
import type { SectionProgressRow } from "@/features/mentor-inventory-progress/schemas";

const USER = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-000000000002";
const GROUP: MyInventoryGroup = { key: "7-9", iterationId: 7, teamId: 9, label: "Güz · Mobil" };

function sectionRow(
  participantId: string,
  section: string,
  position: number,
  baseline: number | null,
  end: number | null,
  gap: number | null,
): SectionProgressRow {
  return {
    participant_id: participantId,
    iteration_id: 7,
    team_id: 9,
    section,
    section_position: position,
    baseline_score: baseline,
    end_score: end,
    inventory_gap: gap,
    compared_question_count: gap === null ? 0 : 2,
  };
}

function answerRow(
  participantId: string,
  questionId: string,
  position: number,
  changed: boolean | null,
): MyAnswerChangeRow {
  return {
    participant_id: participantId,
    iteration_id: 7,
    team_id: 9,
    section: "İletişim",
    position,
    inventory_question_id: questionId,
    question_text: "Cevap sorusu " + questionId,
    baseline_answers: ["eski"],
    end_answers: ["yeni"],
    is_changed: changed,
  };
}

describe("MyInventoryProgressView", () => {
  it("shows the no-results empty state and the AC5 information note", () => {
    const html = renderToStaticMarkup(
      <MyInventoryProgressView data={{ groups: [], progress: null }} />,
    );

    expect(html).toContain("Sonucu yayımlanmış bir başlangıç veya bitiş envanteriniz henüz yok.");
    expect(html).toContain("genel sprint puanınızdan ayrıdır");
    const incomplete = buildMyInventoryProgress(
      USER,
      GROUP,
      [sectionRow(USER, "Bitiş eksik", 1, 3, null, null)],
      [],
    );
    if (!incomplete) throw new Error("Expected incomplete participant progress");
    const incompleteHtml = renderToStaticMarkup(
      <MyInventoryProgressView data={{ groups: [GROUP], progress: incomplete }} />,
    );
    expect(incompleteHtml).toContain("Bitiş envanteri sonucunuz yok; fark hesaplanamadı.");
  });

  it("shows the missing-inventory warning, AC5 note, change labels, and answer-change states", () => {
    const sections = [
      sectionRow(USER, "Artan bölüm", 1, 2, 3, 1),
      sectionRow(USER, "Azalan bölüm", 2, 4, 3, -1),
      sectionRow(USER, "Değişmeyen bölüm", 3, 3, 3, 0),
      sectionRow(USER, "Bitiş eksik", 4, 3, null, null),
    ];
    const answers = [
      answerRow(USER, "q1", 1, true),
      answerRow(USER, "q2", 2, false),
      answerRow(USER, "q3", 3, null),
    ];
    const progress = buildMyInventoryProgress(USER, GROUP, sections, answers);
    if (!progress) throw new Error("Expected participant progress");

    const html = renderToStaticMarkup(
      <MyInventoryProgressView data={{ groups: [GROUP], progress }} />,
    );
    expect(html).toContain("genel sprint puanınızdan ayrıdır");
    const incomplete = buildMyInventoryProgress(
      USER,
      GROUP,
      [sectionRow(USER, "Bitiş eksik", 1, 3, null, null)],
      [],
    );
    if (!incomplete) throw new Error("Expected incomplete participant progress");
    const incompleteHtml = renderToStaticMarkup(
      <MyInventoryProgressView data={{ groups: [GROUP], progress: incomplete }} />,
    );
    expect(incompleteHtml).toContain("Bitiş envanteri sonucunuz yok; fark hesaplanamadı.");
    expect(html).toContain("Artış");
    expect(html).toContain("Azalış");
    expect(html).toContain("Değişmedi");
    expect(html).toContain("Değişti");
    expect(html).toContain("Karşılaştırılamaz");
  });

  it("writes each tied section's own scores in the highlight card (PR #189 review)", () => {
    const progress = buildMyInventoryProgress(
      USER,
      GROUP,
      [
        sectionRow(USER, "İletişim", 1, 2, 3, 1),
        sectionRow(USER, "Takım çalışması", 2, 3.5, 4.5, 1),
        sectionRow(USER, "Planlama", 3, 3, 2.5, -0.5),
      ],
      [],
    );
    if (!progress) throw new Error("Expected participant progress");

    const html = renderToStaticMarkup(
      <MyInventoryProgressView data={{ groups: [GROUP], progress }} />,
    ).replaceAll("<!-- -->", "");
    const improvedCard = html.slice(
      html.indexOf("En çok gelişen bölüm"),
      html.indexOf("En çok gerileyen bölüm"),
    );

    expect(improvedCard).toContain("İletişim, Takım çalışması");
    expect(improvedCard).toMatch(/İletişim:.*?2,0 → 3,0.*?\+1,0 Artış/);
    expect(improvedCard).toMatch(/Takım çalışması:.*?3,5 → 4,5.*?\+1,0 Artış/);
    // Takım çalışması must not borrow İletişim's scores any more.
    expect(improvedCard.match(/2,0 → 3,0/g)).toHaveLength(1);

    // A single section keeps the old look: no section prefix, just its scores.
    const declinedCard = html.slice(html.indexOf("En çok gerileyen bölüm"));
    expect(declinedCard).toContain("3,0 → 2,5");
    expect(declinedCard).not.toContain("Planlama:");
  });

  it("does not render another participant's section or answer even if RPC rows contain them", () => {
    const sections = [
      sectionRow(USER, "Kendi bölümüm", 1, 2, 3, 1),
      sectionRow(OTHER, "Gizli başka bölüm", 2, 1, 5, 4),
    ];
    const answers = [
      answerRow(USER, "own", 1, true),
      answerRow(OTHER, "private", 2, true),
    ];
    const progress = buildMyInventoryProgress(USER, GROUP, sections, answers);
    if (!progress) throw new Error("Expected participant progress");

    const html = renderToStaticMarkup(
      <MyInventoryProgressView data={{ groups: [GROUP], progress }} />,
    );

    expect(html).toContain("Kendi bölümüm");
    expect(html).toContain("Cevap sorusu own");
    expect(html).not.toContain("Gizli başka bölüm");
    expect(html).not.toContain("Cevap sorusu private");
  });
});

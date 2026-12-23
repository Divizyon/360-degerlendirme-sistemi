import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/envanter-gelisimi" }));

import { buildTeamProgress } from "./inventory-progress";
import { InventoryProgressView } from "./inventory-progress-view";
import { INVENTORY_PROGRESS_MESSAGES, type InventoryProgressPageData, type MemberDetailData } from "./load-inventory-progress";
import { MemberDetailView } from "./member-detail-view";
import type { SectionProgressRow } from "./schemas";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const C = "00000000-0000-4000-8000-00000000000c";

function row(participant: string, section: string, position: number, baseline: number, end: number | null) {
  return {
    participant_id: participant,
    iteration_id: 2,
    team_id: 10,
    section,
    section_position: position,
    baseline_score: baseline,
    end_score: end,
    inventory_gap: end === null ? null : end - baseline,
    compared_question_count: end === null ? 0 : 4,
  } satisfies SectionProgressRow;
}

const progress = buildTeamProgress(
  [
    row(A, "İletişim", 1, 3.2, 3.8),
    row(A, "Problem çözme", 2, 3.1, 4.3),
    row(B, "İletişim", 1, 3.9, 3.7),
    row(B, "Problem çözme", 2, 3.8, 3.4),
    row(C, "İletişim", 1, 3, null),
  ],
  new Map([
    [A, "Deniz Arslan"],
    [B, "Mert Doğan"],
    [C, "Ece Yıldız"],
  ]),
);

const group = { key: "2-10", label: "2026 Güz", iterationName: "2026 Güz", teamName: "Mobil ekip" };
const pageData: InventoryProgressPageData = { groups: [group], selected: group, progress };

describe("InventoryProgressView", () => {
  it("shows the empty state when nothing is published", () => {
    const html = renderToStaticMarkup(
      <InventoryProgressView data={{ groups: [], selected: null, progress: null }} view="members" sectionParam={null} />,
    );
    expect(html).toContain("Gösterilecek envanter sonucu yok");
    expect(html).toContain(INVENTORY_PROGRESS_MESSAGES.noResults);
  });

  it("lists every member with a link to the detail page", () => {
    const html = renderToStaticMarkup(<InventoryProgressView data={pageData} view="members" sectionParam={null} />);
    // Efe (23 Ara): period and team in the "Dönem" select (no description), views as browser tabs, note as (i).
    expect(html).toContain("2026 Güz");
    expect(html).toContain("Mobil ekip");
    expect(html).toContain('data-browser-tab="active"');
    expect(html).toMatch(/<button[^>]*aria-label="Yalnızca sonucu yayımlanmış envanterler gösterilir/);
    expect(html).toContain("2 / 3");
    for (const name of ["Deniz Arslan", "Mert Doğan", "Ece Yıldız"]) expect(html).toContain(name);
    expect(html).toContain(`/envanter-gelisimi/${A}?grup=2-10`);
    expect(html).toContain("Bitiş envanteri sonucu yok");
    expect(html).toContain('aria-current="page"');
  });

  it("ranks the chosen section and lists who is left out and why (AC3, AC4)", () => {
    const html = renderToStaticMarkup(
      <InventoryProgressView data={pageData} view="sections" sectionParam="Problem çözme" />,
    );
    expect(html).toContain("Problem çözme: üyelerin farkı");
    expect(html).toContain("2 / 3 üye karşılaştırıldı");
    expect(html).toContain("En çok gelişen");
    expect(html).toContain("+1,2");
    expect(html).toContain("−0,4");
    expect(html).toContain("Sıralamaya girmeyenler");
    expect(html).toContain("Bitiş envanteri sonucu yok");
    expect(html.indexOf("Deniz Arslan")).toBeLessThan(html.lastIndexOf("Mert Doğan"));
  });

  it("opens a member from the whole ranked row (RowLink), not an underlined name", () => {
    const html = renderToStaticMarkup(
      <InventoryProgressView data={pageData} view="sections" sectionParam="Problem çözme" />,
    );
    expect(html).toMatch(/data-slot="row-link"[^>]*>Deniz Arslan</);
    expect(html).not.toContain("underline underline-offset-4");
  });
});

describe("MemberDetailView", () => {
  const member = progress.members.find((item) => item.participantId === A);
  if (!member) throw new Error("test data");
  const detail: MemberDetailData = {
    group,
    member,
    members: progress.members.map((item) => ({ participantId: item.participantId, name: item.name })),
    teamSections: progress.sections,
    teamAverageGap: progress.teamAverageGap,
    answers: [
      { questionId: "q1", section: "Teknik", question: "Alan?", before: "Frontend", after: "Mobil", changed: true },
      { questionId: "q2", section: "Takım", question: "Rol?", before: "Geliştirici", after: "Geliştirici", changed: false },
    ],
  };

  it("shows the member's scores, the team average and the answers", () => {
    const html = renderToStaticMarkup(<MemberDetailView data={detail} onlyChanged={false} />);
    expect(html).toMatch(/<h1>Deniz Arslan<button[^>]*aria-label="/);
    expect(html).toContain("Ekip ortalaması farkı");
    expect(html).toContain("Tümü (2)");
    expect(html).toContain("Değişenler (1)");
    expect(html).toContain("Frontend");
    expect(html).toContain("Geliştirici");
    // Member switch in the shared select look ("Üye"); the answer filter is a segment.
    expect(html).toMatch(/>Üye<\/span>/);
    expect(html).toMatch(/aria-current="page" class="[^"]*bg-\[var\(--accent-default\)\][^"]*"[^>]*>Tümü \(2\)/);
  });

  it("shows only changed answers with the filter", () => {
    const html = renderToStaticMarkup(<MemberDetailView data={detail} onlyChanged />);
    expect(html).toContain("Mobil");
    expect(html).not.toContain("Rol?");
  });

  it("puts nothing before the h1 in the header, so the title lines up with other pages (UI/UX, 23 Ara)", () => {
    const html = renderToStaticMarkup(<MemberDetailView data={detail} onlyChanged={false} />);
    expect(html).toMatch(/<header[^>]*><h1>Deniz Arslan/);
  });

  it("hides the Tümü / Değişenler segment without answers and keeps the empty text", () => {
    const html = renderToStaticMarkup(<MemberDetailView data={{ ...detail, answers: [] }} onlyChanged={false} />);
    expect(html).not.toContain("Tümü (0)");
    expect(html).not.toContain('aria-label="Cevap süzgeci"');
    expect(html).toContain("Bu envanterde puanlanmayan soru yok.");
  });
});

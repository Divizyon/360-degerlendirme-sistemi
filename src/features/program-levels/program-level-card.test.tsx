import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { ProgramLevelPeriodRow, ProgramLevelsPageData } from "./load-program-levels";
import { formatLevelRange, levelStars, ProgramLevelCard } from "./program-level-card";
import { ProgramLevelsCardsView, sprintTabs } from "./program-levels-cards-view";

const LEVELS = [
  { id: "l1", label: "Başlangıç", rank: 1, minScore: 1, maxScore: 2.4 },
  { id: "l2", label: "Gelişen", rank: 2, minScore: 2.5, maxScore: 3.4 },
  { id: "l3", label: "Yetkin", rank: 3, minScore: 3.5, maxScore: 4.2 },
  { id: "l4", label: "İleri", rank: 4, minScore: 4.3, maxScore: 5 },
];

function row(over: Partial<ProgramLevelPeriodRow> = {}): ProgramLevelPeriodRow {
  return {
    periodId: "p1",
    periodTitle: "Demo dönem",
    periodSource: "system",
    sprintName: "Sprint 3",
    teamName: "Mobil",
    periodStatus: "closed",
    resultStatus: "approved",
    displayStatus: "approved",
    levels: LEVELS,
    selectedLevelId: "l2",
    selectedLevelLabel: "Gelişen",
    entry: { byName: "Elif Kaya", at: "2026-12-17T09:00:00Z" },
    locked: false,
    ...over,
  } as ProgramLevelPeriodRow;
}

const text = (html: string) => html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("ProgramLevelCard", () => {
  it("formats the range and the stars", () => {
    expect(formatLevelRange(LEVELS[0])).toBe("1,0 – 2,4");
    expect(levelStars(2, 4)).toBe("★★☆☆");
    expect(levelStars(9, 4)).toBe("★★★★");
  });

  it("shows an editable level with stars, range, who and when, and the change button", () => {
    const t = text(renderToStaticMarkup(<ProgramLevelCard row={row()} onSave={vi.fn()} onDelete={vi.fn()} />));
    expect(t).toContain("Düzenlenebilir");
    expect(t).toContain("Gelişen");
    expect(t).toContain("★★☆☆");
    expect(t).toContain("Puan aralığı 2,5 – 3,4 · Elif Kaya, 17 Ara 2026");
    expect(t).toContain("Seviyeyi değiştir");
  });

  it("shows a locked level with the lock note and no button", () => {
    const t = text(
      renderToStaticMarkup(<ProgramLevelCard row={row({ locked: true })} onSave={vi.fn()} onDelete={vi.fn()} />),
    );
    expect(t).toContain("Kilitli");
    expect(t).toContain("Sonuçlar yayımlandığı için değiştirilemez.");
    expect(t).not.toContain("Seviyeyi değiştir");
  });

  it("asks to choose when nothing is selected, and explains a missing level list", () => {
    expect(
      text(
        renderToStaticMarkup(
          <ProgramLevelCard row={row({ selectedLevelId: null, entry: null })} onSave={vi.fn()} onDelete={vi.fn()} />,
        ),
      ),
    ).toContain("Seçilmedi Seviye seç");
    expect(
      text(renderToStaticMarkup(<ProgramLevelCard row={row({ levels: [], selectedLevelId: null })} onSave={vi.fn()} onDelete={vi.fn()} />)),
    ).toContain("seviye listesi tanımlanmamış");
  });
});

describe("ProgramLevelsCardsView", () => {
  const data: ProgramLevelsPageData = {
    periods: [row(), row({ periodId: "p2", teamName: "Web", locked: true }), row({ periodId: "p3", sprintName: "Sprint 2" })],
  };

  it("lists sprints newest first and shows the first sprint's cards", () => {
    expect(sprintTabs(data)).toEqual(["Sprint 3", "Sprint 2"]);
    const html = renderToStaticMarkup(<ProgramLevelsCardsView data={data} onSave={vi.fn()} onDelete={vi.fn()} />);
    expect(html.match(/data-slot="program-level-card"/g)).toHaveLength(2);
    expect(text(html)).toContain("2 dönem · 1 kilitli · 1 düzenlenebilir");
  });

  it("shows an empty state without periods", () => {
    const html = renderToStaticMarkup(<ProgramLevelsCardsView data={{ periods: [] }} onSave={vi.fn()} onDelete={vi.fn()} />);
    expect(text(html)).toContain("Dönem bulunamadı");
  });
});

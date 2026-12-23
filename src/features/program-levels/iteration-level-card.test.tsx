import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { formatBound, IterationLevelCard, levelStars } from "./iteration-level-card";
import { IterationLevelsTable } from "./iteration-levels-table";
import { IterationLevelsEditor, parseScoreInput, validateRows } from "./iteration-levels-editor";

const LEVELS = [
  { label: "Başlangıç", minScore: 1, maxScore: 1.99 },
  { label: "Gelişmekte", minScore: 2, maxScore: 2.99 },
  { label: "Yetkin", minScore: 3, maxScore: 3.99 },
  { label: "İleri", minScore: 4, maxScore: 5 },
];

describe("IterationLevelCard", () => {
  it("sprint puanından seviyeyi, yıldızları ve bütün aralıkları gösterir; geçerli satır işaretli", () => {
    const html = renderToStaticMarkup(
      <IterationLevelCard sprintName="Program İzleme" average={3.5134} levels={LEVELS} canEdit />,
    );
    expect(html).toContain(">Yetkin</p>");
    expect(html).toContain("★★★☆");
    expect(html).toContain("3,51");
    expect(html).toContain("1,00 – 1,99");
    expect(html).toContain("4,00 – 5,00");
    expect(html).toMatch(/aria-current="true"[^>]*><span[^>]*>Yetkin/);
    expect(html).toContain('href="/program-seviyesi"');
    expect(html).toContain("Düzenle");
  });

  it("boşluğa düşen puanda 'Tanımlı aralık dışında'; düzenleme izni yoksa buton yok", () => {
    const html = renderToStaticMarkup(
      <IterationLevelCard
        sprintName="S"
        average={2.7}
        levels={[LEVELS[0], LEVELS[2]]}
        canEdit={false}
      />,
    );
    expect(html).toContain("Tanımlı aralık dışında");
    expect(html).not.toContain('aria-current="true"');
    expect(html).not.toContain("Düzenle");
  });

  it("puan yoksa ya da seviye tanımlı değilse bunu söyler", () => {
    expect(renderToStaticMarkup(<IterationLevelCard sprintName="S" average={null} levels={LEVELS} canEdit={false} />)).toContain(
      "Bu sprintte henüz hesaplanmış puan yok.",
    );
    expect(renderToStaticMarkup(<IterationLevelCard sprintName="S" average={3} levels={[]} canEdit={false} />)).toContain(
      "Bu program için seviye tanımlanmamış.",
    );
  });

  it("yardımcılar", () => {
    expect(levelStars(2, 4)).toBe("★★☆☆");
    expect(formatBound(4)).toBe("4,00");
  });
});

describe("IterationLevelsEditor", () => {
  const stored = LEVELS.map((level, index) => ({ ...level, id: `l${index}`, position: index + 1 }));

  it("program ekibine düzenlenebilir satırlar, sıra/sil düğmeleri ve Kaydet gösterir", () => {
    const html = renderToStaticMarkup(
      <IterationLevelsEditor iterationId={97} levels={stored} updatedAt={null} onSave={vi.fn()} />,
    );
    expect(html).toContain('value="Yetkin"');
    expect(html).toContain('value="3,99"');
    expect(html).toContain("Seviye ekle");
    expect(html).toContain('aria-label="İleri sil"');
    expect(html).toContain('aria-label="Başlangıç yukarı taşı"');
    expect(html).toContain(">Kaydet</button>");
    expect(html).not.toContain("kapsamadığı");
  });

  it("direktöre salt okunur gösterir; boşluk varsa uyarır", () => {
    const html = renderToStaticMarkup(
      <IterationLevelsTable levels={[stored[0], stored[3]]} />,
    );
    expect(html).not.toContain("<input");
    expect(html).toContain("1,00 – 1,99");
    expect(html).toContain("Seviyeleri program ekibi düzenler.");
    expect(html).toContain("2,00 – 3,99");
    expect(html).toContain("Tanımlı aralık dışında");
  });

  it("girdiyi sayıya çevirir ve satır hatalarını eşler", () => {
    expect(parseScoreInput(" 3,99 ")).toBe(3.99);
    expect(Number.isNaN(parseScoreInput(""))).toBe(true);
    const invalid = validateRows([
      { label: "A", min: "1", max: "3" },
      { label: "", min: "x", max: "5" },
    ]);
    expect(!invalid.ok && invalid.rowErrors[1]).toEqual({ label: "Seviye adı boş olamaz.", min: "Alt sınır sayı olmalıdır." });
    const overlapping = validateRows([
      { label: "A", min: "1", max: "3" },
      { label: "B", min: "3", max: "5" },
    ]);
    expect(!overlapping.ok && overlapping.rowErrors[1].min).toContain("çakışamaz");
    expect(validateRows([{ label: "A", min: "1,00", max: "5" }])).toEqual({
      ok: true,
      levels: [{ label: "A", minScore: 1, maxScore: 5 }],
    });
  });
});

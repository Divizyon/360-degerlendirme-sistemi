// Karşılaştırma ekranının "Önce / sonra" radarı (prototip PAGES.kkars, CU-z8r3fedk9n).
// Saf yardımcı: yeni puan hesaplamaz; sunucunun hazırladığı hücreleri (compare-my-periods.ts) seçer.
// Radar tek ilişkiyle çizilir: seçili ilişki, yoksa RELATIONS sırasında en az 3 yetkinlikte
// iki dönemde de puanı olan ilk ilişki. Gizli ya da eksik puan eksende boş kalır (asla 0 değil).
import { RELATIONS, type Relation } from "./calculate-results";
import type { MyPeriodComparison } from "./compare-my-periods";

export const RADAR_MIN_AXES = 3;

export type BeforeAfterRadar = {
  relation: Relation;
  axes: string[];
  first: (number | null)[];
  second: (number | null)[];
};

function radarFor(comparison: MyPeriodComparison, relation: Relation): BeforeAfterRadar | null {
  const rows = comparison.rows.flatMap((row) => {
    const cell = row.cells.find((candidate) => candidate.relation === relation);
    return cell && cell.first !== null && cell.second !== null
      ? [{ name: row.competencyName, first: cell.first, second: cell.second }]
      : [];
  });
  if (rows.length < RADAR_MIN_AXES) return null;
  return {
    relation,
    axes: rows.map((row) => row.name),
    first: rows.map((row) => row.first),
    second: rows.map((row) => row.second),
  };
}

/** Önce/sonra radarının verisi; yeterli ortak yetkinlik yoksa null (radar çizilmez). */
export function beforeAfterRadar(
  comparison: MyPeriodComparison,
  selected: Relation | null,
): BeforeAfterRadar | null {
  if (selected) return radarFor(comparison, selected);
  for (const relation of RELATIONS) {
    const radar = radarFor(comparison, relation);
    if (radar) return radar;
  }
  return null;
}

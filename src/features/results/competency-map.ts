// "Yetkinlik haritası"nın (örümcek ağı grafiği) saf hesapları: köşelerin yeri ve çizilecek kenarlar.
// Koordinatlar yüzdedir (0–100); harita kare bir alanda, merkezi ortada.
import { RELATIONS, type Relation } from "./calculate-results";
import type { CompetencyChartRow } from "./my-competency-chart-data";

/** Bundan az yetkinlikle kapalı bir şekil çizilemez. */
export const MIN_MAP_COMPETENCIES = 3;

const MAX_SCORE = 5;
const CENTER = 50;

export type MapPoint = { x: number; y: number };

// Sunucu ve tarayıcı aynı metni üretsin diye yuvarlanır.
const round = (value: number) => Math.round(value * 100) / 100;

/** `index`. yetkinliğin ekseninde puanın yeri; ilk eksen yukarı bakar, sonrakiler saat yönündedir. */
export function mapPoint(index: number, count: number, score: number, radius: number): MapPoint {
  const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
  const distance = (score / MAX_SCORE) * radius;
  return { x: round(CENTER + Math.cos(angle) * distance), y: round(CENTER + Math.sin(angle) * distance) };
}

export type MapShape = {
  points: MapPoint[];
  /** Yalnızca iki ucunda da puan olan komşu eksenler birleşir; eksik puan varmış gibi görünmez. */
  edges: { from: MapPoint; to: MapPoint }[];
  /** Bütün eksenlerde puan varsa şeklin içi doldurulur. */
  closed: boolean;
};

export function mapShape(scores: readonly (number | null)[], radius: number): MapShape {
  const corners = scores.map((score, index) => (score === null ? null : mapPoint(index, scores.length, score, radius)));
  return {
    points: corners.filter((point): point is MapPoint => point !== null),
    edges: corners.flatMap((from, index) => {
      const to = corners[(index + 1) % corners.length];
      return from && to ? [{ from, to }] : [];
    }),
    closed: corners.every((point) => point !== null),
  };
}

/** Karşılaştırılabilecek ilişkiler: en az bir yetkinlikte değerlendirmesi (gizli de olsa) olanlar. */
export function comparableRelations(rows: readonly CompetencyChartRow[]): Relation[] {
  return RELATIONS.filter(
    (relation) => relation !== "self" && rows.some((row) => row.statuses[relation] !== "no_evaluation"),
  );
}

/** İlk açılışta seçili olan: puanı gösterilebilen ilk ilişki. */
export function defaultRelation(rows: readonly CompetencyChartRow[]): Relation | null {
  const relations = comparableRelations(rows);
  return relations.find((relation) => rows.some((row) => row.scores[relation] !== null)) ?? relations[0] ?? null;
}

export const NO_PROGRAM_TEAM_MESSAGE = "Bu dönemde program ekibi değerlendirmesi yok";

export type MapTab = { relation: Relation; available: boolean };

/**
 * Karşılaştırma sekmeleri: değerlendirmesi olan ilişkiler, ayrıca "Program ekibi" her zaman.
 * Program ekibi değerlendirmesi yoksa sekme pasif durur (Efe rev28).
 */
export function mapTabs(rows: readonly CompetencyChartRow[]): MapTab[] {
  const available = new Set(comparableRelations(rows));
  return RELATIONS.filter((relation) => relation !== "self" && (available.has(relation) || relation === "program_team")).map(
    (relation) => ({ relation, available: available.has(relation) }),
  );
}

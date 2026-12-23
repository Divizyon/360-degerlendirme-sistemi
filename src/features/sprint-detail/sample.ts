// Sprint detayının örnek verisi (088): yayımlanmış sonuç yokken sonuçlar özetindeki örnek sprintlerin detayı. Sprint
// puanları, farklar, kişi ve form sayıları, 4 dönemlik seyir ve yetkinlik puanları sonuçlar özetinin örnek verisinden
// (team-results/sample-overview.ts) gelir; burada yalnız o veride olmayanlar durur: ilişki bazında puanlar, kişiler ve
// yorum sayısı. Kişi adları uydurmadır; kimlikler negatiftir. Model gerçek veriyle aynı fonksiyondan geçer.
import {
  SAMPLE_COMPETENCIES,
  SAMPLE_LINES,
  SAMPLE_OVERVIEW_DATA,
} from "@/features/team-results/sample-overview";
import { resultsModeHref } from "@/features/inventory-results/results-mode";
import { SAMPLE_SPRINT_KEY_PREFIX, sprintSlug } from "@/features/team-results/results-overview";

import { buildSprintDetailModel, type SprintDetailModel, type SprintDetailRelationScore } from "./model";
import type { SprintDetailPerson } from "./insights";

type SampleExtras = {
  /** Gösterilen dönemin yetkinlik puanına göre öz / ekip / yönetici farkı. */
  relationOffsets: { self: number; team: number; manager: number };
  /** Kişi genel puanları: [ad, önceki dönem, gösterilen dönem]. Ortalamaları sprint puanına eşittir. */
  people: readonly (readonly [string, number, number])[];
  comments: number;
};

/** Sprint adına göre ek örnek veri (SAMPLE_LINES adlarıyla). */
export const SAMPLE_SPRINT_EXTRAS: Readonly<Record<string, SampleExtras>> = {
  "360 Değerlendirme": {
    relationOffsets: { self: -0.17, team: 0.07, manager: 0.02 },
    people: [
      ["Zeynep Demir", 4.2, 4.52],
      ["Elif Yıldız", 4.43, 4.48],
      ["Burak Şahin", 4.34, 4.4],
      ["Selin Aydın", 4.26, 4.3],
      ["Mert Koç", 4.19, 4.26],
      ["Can Öztürk", 3.78, 3.9],
    ],
    comments: 41,
  },
  Marketplace: {
    relationOffsets: { self: -0.12, team: 0.05, manager: 0.03 },
    people: [
      ["Deniz Arslan", 3.98, 4.36],
      ["Ece Kılıç", 4.21, 4.4],
      ["Kerem Çelik", 4.1, 4.25],
      ["Ayşe Kurt", 4.02, 4.2],
      ["Emre Doğan", 4.15, 4.12],
      ["Defne Polat", 3.95, 4.1],
      ["Onur Aksoy", 4.05, 4.11],
      ["Ceren Yalçın", 3.94, 3.98],
    ],
    comments: 54,
  },
  "Program İzleme": {
    relationOffsets: { self: -0.2, team: 0.06, manager: 0.1 },
    people: [
      ["Barış Erdem", 3.95, 4.18],
      ["İrem Uçar", 4.12, 4.2],
      ["Tolga Kaya", 4.05, 4.09],
      ["Nazlı Güneş", 4.08, 4.02],
      ["Kaan Özkan", 3.95, 3.91],
    ],
    comments: 27,
  },
  Günlük: {
    relationOffsets: { self: -0.08, team: 0.04, manager: -0.05 },
    people: [
      ["Hakan Bulut", 4.1, 3.98],
      ["Pelin Acar", 3.98, 4.05],
      ["Serkan Tekin", 4.12, 3.9],
      ["Duygu Aslan", 3.96, 3.83],
    ],
    comments: 18,
  },
};

const round2 = (value: number) => Math.round(value * 100) / 100;

/** Örnek sprintin adres anahtarı: "ornek-360-degerlendirme". */
export const sampleSprintKey = (name: string) => `${SAMPLE_SPRINT_KEY_PREFIX}${sprintSlug(name)}`;

/** Örnek sprint detaylarının anahtarları, sonuçlar özetindeki sırayla. */
export const SAMPLE_SPRINT_KEYS: readonly string[] = SAMPLE_LINES.map((line) => sampleSprintKey(line.name));

/** Örnek sprint detayı; anahtar örnek sprintlerden biri değilse null. Her zaman "Örnek veri" (sample: true). */
export function sampleSprintDetail(key: string): SprintDetailModel | null {
  const lineIndex = SAMPLE_LINES.findIndex((line) => sampleSprintKey(line.name) === key);
  const line = SAMPLE_LINES[lineIndex];
  if (!line) return null;
  const extras = SAMPLE_SPRINT_EXTRAS[line.name];

  const relationScores: SprintDetailRelationScore[] | null = extras
    ? SAMPLE_COMPETENCIES.map((competency) => {
        const current = round2(competency.previous[lineIndex] + competency.changes[lineIndex]);
        const { self, team, manager } = extras.relationOffsets;
        return {
          competencyId: competency.id,
          self: round2(current + self),
          team: round2(current + team),
          manager: round2(current + manager),
        };
      })
    : null;
  const people: SprintDetailPerson[] | null = extras
    ? extras.people.map(([name, previous, current]) => ({ name, previous, current }))
    : null;

  return buildSprintDetailModel({
    key,
    sample: true,
    backHref: resultsModeHref("sprint"),
    overview: SAMPLE_OVERVIEW_DATA,
    sprintId: line.sprintId,
    relationScores,
    people,
    commentCount: extras?.comments ?? null,
  });
}

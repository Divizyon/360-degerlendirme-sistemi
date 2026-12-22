// When the charts would say nothing: both sides are the same choice, or a side has no score at all. Pure.
import type { GrowthComparison, SideSummary } from "./comparison";
import type { GrowthOptions } from "./load-growth-comparison";
import { GROWTH_PATH } from "./selection";

export type BlockedMessage = { title: string; description: string; action?: { href: string; label: string } };

const sideName = ({ title, detail }: SideSummary) => (detail === "" ? title : `${title} · ${detail}`);

function isEmptySide({ competencies, types, people, ...sides }: GrowthComparison, side: "first" | "second"): boolean {
  return (
    sides[side].score === null &&
    competencies.every((row) => row[side].score === null) &&
    types.every((row) => row[side].score === null) &&
    (people === null || people[side].length === 0)
  );
}

function identicalMessage({ selection, first }: GrowthComparison, options: GrowthOptions): BlockedMessage {
  const { kind } = selection;
  if (kind === "donem" && options.iterations.length === 1) {
    return {
      title: "Karşılaştırmak için ikinci bir dönem gerekiyor",
      description: `Şimdilik yalnız ${first.title} döneminin sonuçları var. Yeni dönemin sonuçları yayımlanınca karşılaştırma burada açılır.`,
      action:
        options.sprints.length > 1 ? { href: `${GROWTH_PATH}?tur=sprint`, label: "Sprintleri karşılaştır" } : undefined,
    };
  }
  if (kind === "sprint" && options.sprints.length === 1) {
    return {
      title: "Karşılaştırmak için ikinci bir sprint gerekiyor",
      description:
        `Şimdilik yalnız ${first.title} sonuçları yayımlandı.` +
        (options.teams.length > 1 ? " İstersen yukarıdan iki farklı ekip seçebilirsin." : ""),
    };
  }
  if (selection.first.kind === "katilimci") {
    const { participantId } = selection.first;
    if (options.people.find((person) => person.id === participantId)?.sprintIds.length === 1) {
      return {
        title: "Bu katılımcının tek sprint sonucu var",
        description: "Gelişimini görmek için ikinci bir sprint gerekiyor. İstersen yukarıdan başka bir katılımcı seçebilirsin.",
      };
    }
  }
  return {
    title: "İki tarafta da aynı seçim var",
    description: "Farkı görmek için yukarıdan taraflardan birini değiştir.",
  };
}

/** What to show in place of the charts; null when there is something to compare. */
export function blockedMessage(comparison: GrowthComparison, options: GrowthOptions): BlockedMessage | null {
  if (comparison.identical) return identicalMessage(comparison, options);
  const empty = (["first", "second"] as const).filter((side) => isEmptySide(comparison, side));
  if (empty.length === 0) return null;
  return {
    title: empty.length === 2 ? "Bu seçimde puan yok" : `${sideName(comparison[empty[0]])}: puan yok`,
    description: "Sonuç yayımlanmış ama puanı olan katılımcı bulunmuyor. Yukarıdan başka bir seçim yap.",
  };
}

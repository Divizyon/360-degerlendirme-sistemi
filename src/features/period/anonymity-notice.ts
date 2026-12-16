import type { RaterType } from "@/lib/rater-types";

/**
 * Anonymity notice shown at the top of the evaluation form, per relation
 * (design-rules v4 §6 "Anonimlik metni"; rule: AGENTS.md §6 Anonimlik).
 * Self, mentor and program team evaluations are not anonymous, so their text
 * never says "anonim" as if it were; the 3-rater threshold exists only for teammate.
 */
export const ANONYMITY_NOTICES: Record<RaterType, string> = {
  self: "Bu öz değerlendirmedir, anonim değildir. Puanların sonuçlarında öz değerlendirme olarak görünür.",
  teammate:
    "Yanıtların akranına anonim gösterilir. Akran sonuçları, en az 3 kişi değerlendirdiğinde görünür. Yetkili program ekibi kimliğini görebilir.",
  mentor:
    "Bu değerlendirme anonim değildir. Katılımcı puanlarını ve yorumlarını adınla görür.",
  program_team:
    "Bu değerlendirme anonim değildir. Katılımcı puanlarını ve yorumlarını adınla görür.",
  member_to_mentor:
    "Yanıtların mentoruna anonim gösterilir. Sonuçlar dönem yayımlanınca görünür. Yetkili program ekibi kimliğini görebilir.",
  member_to_program_team:
    "Yanıtların program ekibine anonim gösterilir. Sonuçlar dönem yayımlanınca görünür. Yetkili program ekibi kimliğini görebilir.",
};

/** Relations whose answers are shown anonymously to the evaluated person. */
export const ANONYMOUS_RATER_TYPES: readonly RaterType[] = [
  "teammate",
  "member_to_mentor",
  "member_to_program_team",
];

export function anonymityNotice(raterType: RaterType): string {
  return ANONYMITY_NOTICES[raterType];
}

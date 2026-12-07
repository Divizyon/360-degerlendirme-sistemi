// US 2.1.1 – envanter aktarımı için gereken listeler: katılımcılar, onaylı
// madde listesi ve envanteri zaten kayıtlı olanlar. Saf dönüştürücüler;
// Supabase'den okuma load-context.ts'de.
//
// İlk ikisi karar bekliyor (şimdilik varsayım), üçüncüsü 360 Veritabanı
// Kararları'na göre:
// - Katılımcı: ortak.user_roles'ta rolü "katilimci" olan, süresi dolmamış,
//   ortak.users'ta aktif kişi.
// - Madde listesi: kaynağı "baseline_inventory" olan en son dönemin soruları.
//   Madde kodu "M" + sıra; yalnızca ölçek soruları puanlanır.
// - Mevcut kayıtlar: envanter döneminde katılımcının kendisine açılmış (self),
//   tamamlanmış ve kaldırılmamış görevi olanlar (cevaplar import_responses ile
//   bu göreve yazılır).
import type { InventoryItem, ParticipantRef } from "./schemas";

export type InventoryQuestionRow = {
  position: number;
  competency_id: string;
  question_type: string;
};

/** Kaydetmek için soru kimliği ve seçenekleri de gerekir. */
export type InventoryQuestionWithOptionsRow = InventoryQuestionRow & {
  id: string;
  question_options: { id: string; score: number | null }[];
};

/** Bir maddenin veritabanındaki karşılığı: import_responses satırı bunlarla kurulur. */
export type InventoryQuestionRef = {
  periodQuestionId: string;
  /** Puan → seçenek; import_responses puanı yalnızca seçenekten alır. */
  optionIdByScore: Record<number, string>;
};

export type ParticipantRoleRow = { user_id: string; expires_at: string | null };

export type UserRow = { id: string; email: string; is_active: boolean };

export function itemCode(position: number): string {
  return `M${position}`;
}

export function toInventoryItems(questions: InventoryQuestionRow[]): InventoryItem[] {
  return [...questions]
    .sort((a, b) => a.position - b.position)
    .map((question) => ({
      code: itemCode(question.position),
      competencyId: question.competency_id,
      scored: question.question_type === "scale",
    }));
}

/** Süresi dolmamış katılımcı rollerinin kişi kimlikleri. */
export function activeParticipantIds(rows: ParticipantRoleRow[], now: Date): string[] {
  const ids = rows
    .filter((row) => row.expires_at === null || new Date(row.expires_at) > now)
    .map((row) => row.user_id);
  return [...new Set(ids)];
}

export function toParticipants(users: UserRow[]): ParticipantRef[] {
  return users.filter((user) => user.is_active).map(({ id, email }) => ({ id, email }));
}

/** Madde kodu → soru kimliği ve puanlı seçenekleri. */
export function toQuestionRefs(
  questions: InventoryQuestionWithOptionsRow[],
): Record<string, InventoryQuestionRef> {
  const refs: Record<string, InventoryQuestionRef> = {};
  for (const question of questions) {
    const optionIdByScore: Record<number, string> = {};
    for (const option of question.question_options) {
      if (option.score !== null) optionIdByScore[option.score] = option.id;
    }
    refs[itemCode(question.position)] = { periodQuestionId: question.id, optionIdByScore };
  }
  return refs;
}

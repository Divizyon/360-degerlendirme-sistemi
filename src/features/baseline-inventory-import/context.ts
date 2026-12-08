// US 2.1.1 – envanter aktarımı için gereken listeler: katılımcılar, onaylı
// madde listesi ve envanteri zaten kayıtlı olanlar. Saf dönüştürücüler;
// Supabase'den okuma load-context.ts'de.
//
// İlk ikisi karar bekliyor (şimdilik varsayım), üçüncüsü 360 Veritabanı
// Kararları'na göre:
// - Katılımcı: ortak.user_roles'ta rolü "katilimci" olan, süresi dolmamış,
//   ortak.users'ta aktif kişi.
// - Madde listesi: kaynağı "baseline_inventory" olan en son dönemin soruları.
//   Sütun adı sorunun metnidir (Google Forms başlığı gibi). Ölçek soruları 1–5 puanla, çoktan seçmeli ve
//   doğru/yanlış sorular seçeneğin adıyla cevaplanır (puan seçenekten gelir);
//   açık uçlu sorular metindir.
// - Mevcut kayıtlar: envanter döneminde katılımcının kendisine açılmış (self),
//   tamamlanmış ve kaldırılmamış görevi olanlar (cevaplar import_responses ile
//   bu göreve yazılır).
import type { InventoryItem, ParticipantRef } from "./schemas";

export type InventoryOptionRow = { id: string; label: string; score: number | null; position: number };

export type InventoryQuestionRow = {
  position: number;
  /** Sorunun metni; dosyadaki sütun başlığıdır. */
  body: string;
  competency_id: string;
  question_type: string;
  question_options: Omit<InventoryOptionRow, "id">[];
};

/** Kaydetmek için soru ve seçenek kimlikleri de gerekir. */
export type InventoryQuestionWithOptionsRow = Omit<InventoryQuestionRow, "question_options"> & {
  id: string;
  question_options: InventoryOptionRow[];
};

/** Bir maddenin veritabanındaki karşılığı: import_responses satırı bunlarla kurulur. */
export type InventoryQuestionRef = {
  periodQuestionId: string;
  /** Puan → seçenek (ölçek soruları); import_responses puanı yalnızca seçenekten alır. */
  optionIdByScore: Record<number, string>;
  /** Seçeneğin adı → seçenek (çoktan seçmeli, doğru/yanlış). */
  optionIdByLabel: Record<string, string>;
};

/** Rol sorgusunun satırı; kişi aynı sorguda gelir (bkz. load-context.ts). */
export type ParticipantRoleRow = {
  expires_at: string | null;
  users: { id: string; email: string; is_active: boolean } | null;
};

const CHOICE_TYPES = new Set(["multiple_choice", "true_false"]);

/**
 * Sorunun dosyadaki sütun adı: dönemdeki metni (baştaki ve sondaki boşluk olmadan).
 * Google Forms dışa aktarımı da başlık olarak soru metnini yazar; tablo (ızgara)
 * sorularında her satır "Soru [Satır]" biçiminde ayrı bir sütundur ve dönemde ayrı
 * bir soru olarak tanımlanır.
 */
export function questionHeader(question: Pick<InventoryQuestionRow, "body">): string {
  return question.body.trim();
}

export function toInventoryItems(questions: InventoryQuestionRow[]): InventoryItem[] {
  return [...questions]
    .sort((a, b) => a.position - b.position)
    .map((question) => {
      const item: InventoryItem = {
        code: questionHeader(question),
        competencyId: question.competency_id,
        scored: question.question_type === "scale",
      };
      if (CHOICE_TYPES.has(question.question_type)) {
        item.choices = [...question.question_options]
          .sort((a, b) => a.position - b.position)
          .map(({ label, score }) => ({ label, score }));
      }
      return item;
    });
}

/** Rolü süresi dolmamış, aktif katılımcılar; aynı kişi bir kez. */
export function toParticipants(rows: ParticipantRoleRow[], now: Date): ParticipantRef[] {
  const byId = new Map<string, ParticipantRef>();
  for (const row of rows) {
    if (row.users === null || !row.users.is_active) continue;
    if (row.expires_at !== null && new Date(row.expires_at) <= now) continue;
    byId.set(row.users.id, { id: row.users.id, email: row.users.email });
  }
  return [...byId.values()];
}

/** Soru metni (sütun adı) → soru kimliği ve seçenekleri. */
export function toQuestionRefs(
  questions: InventoryQuestionWithOptionsRow[],
): Record<string, InventoryQuestionRef> {
  const refs: Record<string, InventoryQuestionRef> = {};
  for (const question of questions) {
    const optionIdByScore: Record<number, string> = {};
    const optionIdByLabel: Record<string, string> = {};
    for (const option of question.question_options) {
      if (option.score !== null) optionIdByScore[option.score] = option.id;
      optionIdByLabel[option.label] = option.id;
    }
    refs[questionHeader(question)] = { periodQuestionId: question.id, optionIdByScore, optionIdByLabel };
  }
  return refs;
}

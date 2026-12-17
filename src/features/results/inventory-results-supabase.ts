// Soruları setten gelen envanter döneminin Supabase sorguları (CU-z8r3fecdtp): ekran ve onay aynı ölçütü kullanır.
import "server-only";

import type { ServerClient } from "@/lib/auth/guard";

import { check } from "./supabase-deps";

/** Dönemin soruları envanter soru setinden mi geliyor? Eski envanterlerde bu bağ boştur. */
export async function hasSetQuestions(supabase: ServerClient, periodId: string): Promise<boolean> {
  const rows = check(
    await supabase
      .schema("deg360")
      .from("period_questions")
      .select("id")
      .eq("period_id", periodId)
      .not("inventory_question_id", "is", null)
      .limit(1),
  );
  return (rows ?? []).length > 0;
}

/** Tamamlanmış, kaldırılmamış öz değerlendirmelerin katılımcıları. */
export async function listAnsweredParticipantIds(supabase: ServerClient, periodId: string): Promise<string[]> {
  const rows = check(
    await supabase
      .schema("deg360")
      .from("assignments")
      .select("ratee_id")
      .eq("period_id", periodId)
      .eq("rater_type", "self")
      .eq("status", "completed")
      .is("removed_at", null),
  );
  return (rows ?? []).map((row) => row.ratee_id);
}

/**
 * Onay şartı: bu dönemde hesaplanmış sonuç satırı olmaz (puan cevaplardan anında hesaplanır),
 * onun yerine en az bir katılımcının cevabı aranır.
 */
export async function hasInventoryAnswers(supabase: ServerClient, periodId: string): Promise<boolean> {
  return (
    (await hasSetQuestions(supabase, periodId)) && (await listAnsweredParticipantIds(supabase, periodId)).length > 0
  );
}

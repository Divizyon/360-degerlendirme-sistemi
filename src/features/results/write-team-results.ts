// deg360.team_results yazımı: hem ilk hesaplama (actions.ts > replaceResults) hem düzeltme sonrası
// yol (recalculate-results-deps.ts) aynı fonksiyonu kullanır. Ekip satırı tüm dönemin ortalaması
// olduğu için her zaman dönemin bütün satırları silinip yeniden yazılır; artık koşulu sağlamayan
// eski satır (ör. katılımcı sayısı 3'ün altına düştü) böylece kalmaz.
// supabase-js tek işlem açamaz; yarıda kalırsa hesaplama tekrar çalıştırılınca düzelir (RPC ayrı task).
import "server-only";

import type { createClient } from "@/lib/supabase/server";

import { keepComputedAt } from "./keep-computed-at";
import { check } from "./supabase-deps";
import type { TeamResultInsert } from "./build-team-results";

type Deg360Client = ReturnType<Awaited<ReturnType<typeof createClient>>["schema"]>;

export async function replaceTeamResults(
  db: Deg360Client,
  periodId: string,
  rows: readonly TeamResultInsert[],
  now: string,
): Promise<void> {
  // US 5.1.3 AC3: içeriği değişmeyen satır eski computed_at'ini korur.
  const old = check(await db.from("team_results").select("*").eq("period_id", periodId));
  const next = keepComputedAt(rows, old, now);
  check(await db.from("team_results").delete().eq("period_id", periodId));
  if (next.length > 0) check(await db.from("team_results").insert(next));
}

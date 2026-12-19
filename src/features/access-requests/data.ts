// Yetki talebi ekranlarının verisi (CU-z8r3fedk9n). Normal sunucu client'ı; RLS ve fonksiyon kontrolleri geçerlidir.
import "server-only";

import { authorizePeerReview, check, lazyClient, logTo } from "@/features/peer-review-grants/supabase-deps";
import { getCurrentRole } from "@/lib/auth/guard";
import { readUserId } from "@/lib/auth/claims";

import { latestOwnAccessRequest, pendingAccessRequests } from "./rules";
import { callDeg360Rpc, type AccessRequestRow } from "./rpc-types";

export type RequestAccessCardData = { latest: AccessRequestRow | null } | null;

/**
 * Akran kayıtları kilit ekranı için: program ekibi üyesinin son talebi. Program ekibi değilse null (düğme gösterilmez).
 * Rol yalnız neyin gösterileceğine karar verir; talebi açma kuralını veritabanı ve Server Action uygular.
 */
export async function getRequestAccessCardData(): Promise<RequestAccessCardData> {
  try {
    const supabase = lazyClient();
    const role = await getCurrentRole({ supabase: await supabase() });
    if (role.status !== "ok" || role.role !== "program_ekibi") return null;
    const userId = readUserId(await (await supabase()).auth.getClaims());
    if (!userId) return null;
    const rows = (check(await callDeg360Rpc(await supabase(), "list_access_requests")) ?? []) as AccessRequestRow[];
    return { latest: latestOwnAccessRequest(rows, userId) };
  } catch (error) {
    logTo("getRequestAccessCardData")(error);
    // Talep durumu okunamazsa düğme yine gösterilir; gönderimde veritabanı kuralı uygular.
    return { latest: null };
  }
}

export type AccessRequestsSectionData =
  | { ok: true; pending: AccessRequestRow[]; decided: AccessRequestRow[]; currentUserId: string }
  | { ok: false; message: string };

/** Akran inceleme yetkisi sayfası için bekleyen ve karar verilmiş talepler (peer_review_grants:read). */
export async function getAccessRequestsSectionData(): Promise<AccessRequestsSectionData> {
  const supabase = lazyClient();
  try {
    const auth = await authorizePeerReview(await supabase(), "read");
    if (!auth.ok) return auth;
    const rows = (check(await callDeg360Rpc(await supabase(), "list_access_requests")) ?? []) as AccessRequestRow[];
    return {
      ok: true,
      pending: pendingAccessRequests(rows),
      decided: rows.filter((row) => row.status === "approved" || row.status === "rejected").slice(0, 10),
      currentUserId: auth.userId,
    };
  } catch (error) {
    logTo("getAccessRequestsSectionData")(error);
    return { ok: false, message: "Yetki talepleri yüklenemedi." };
  }
}

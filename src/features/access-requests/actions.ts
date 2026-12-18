"use server";

// Yetki talebi Server Action'ları (CU-z8r3fedk9n). Yazma yalnız veritabanı fonksiyonlarıyla; tabloya doğrudan yazma yok.
// İstemek ve iptal etmek program ekibi rolü, karar vermek peer_review_grants:create izni ister (yetki vermeyle aynı).
import "server-only";

import { revalidatePath } from "next/cache";

import { check, lazyClient, logTo } from "@/features/peer-review-grants/supabase-deps";
import type { ActionResult } from "@/lib/action-result";
import { requirePermission, requireRole } from "@/lib/auth/guard";

import { cancelAccessRequest, decideAccessRequest, requestAccess, type AuthorizeResult } from "./access-requests";
import { callDeg360Rpc, type AccessRequestRow } from "./rpc-types";

const RECORDS_PATH = "/akran-degerlendirme-kayitlari";
const GRANTS_PATH = "/akran-inceleme-yetkisi";

async function asAuthorize(result: ReturnType<typeof requireRole>): Promise<AuthorizeResult> {
  const auth = await result;
  return auth.ok ? { ok: true, userId: auth.user.id } : auth;
}

export async function requestAccessAction(input: unknown): Promise<ActionResult<null>> {
  const supabase = lazyClient();
  const result = await requestAccess(input, {
    authorize: async () => asAuthorize(requireRole(["program_ekibi"], { supabase: await supabase() })),
    async request(note) {
      check(
        await callDeg360Rpc(await supabase(), "request_access", note ? { p_kind: "peer_review", p_note: note } : { p_kind: "peer_review" }),
      );
    },
    logError: logTo("requestAccessAction"),
  });
  if (result.ok) {
    revalidatePath(RECORDS_PATH);
    revalidatePath(GRANTS_PATH);
  }
  return result;
}

export async function cancelAccessRequestAction(input: unknown): Promise<ActionResult<null>> {
  const supabase = lazyClient();
  const result = await cancelAccessRequest(input, {
    authorize: async () => asAuthorize(requireRole(["program_ekibi"], { supabase: await supabase() })),
    async cancel(requestId) {
      check(await callDeg360Rpc(await supabase(), "cancel_access_request", { p_id: requestId }));
    },
    logError: logTo("cancelAccessRequestAction"),
  });
  if (result.ok) {
    revalidatePath(RECORDS_PATH);
    revalidatePath(GRANTS_PATH);
  }
  return result;
}

export async function decideAccessRequestAction(input: unknown): Promise<ActionResult<{ approved: boolean }>> {
  const supabase = lazyClient();
  const result = await decideAccessRequest(input, {
    authorize: async () =>
      asAuthorize(requirePermission("peer_review_grants", "create", { supabase: await supabase() })),
    async requesterOf(requestId) {
      const rows = check(await callDeg360Rpc(await supabase(), "list_access_requests")) as AccessRequestRow[] | null;
      return rows?.find((row) => row.id === requestId)?.requester_id ?? null;
    },
    async decide(requestId, approve, note) {
      check(
        await callDeg360Rpc(
          await supabase(),
          "decide_access_request",
          note ? { p_id: requestId, p_approve: approve, p_note: note } : { p_id: requestId, p_approve: approve },
        ),
      );
    },
    logError: logTo("decideAccessRequestAction"),
  });
  if (result.ok) {
    revalidatePath(GRANTS_PATH);
    revalidatePath(RECORDS_PATH);
  }
  return result;
}

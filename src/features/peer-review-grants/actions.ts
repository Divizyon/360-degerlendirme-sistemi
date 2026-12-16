"use server";

// Akran inceleme yetkisi verme ve geri alma Server Action'ları (US 6.3.2, T6.3.2-02, CU-z8r3feba6a).
// Yazma yalnızca veritabanı fonksiyonlarıyla yapılır; tabloya doğrudan yazma izni yoktur.
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";

import { grantPeerReview, revokePeerReview } from "./grant-peer-review";
import { authorizePeerReview, check, lazyClient, logTo } from "./supabase-deps";

const PAGE_PATH = "/akran-inceleme-yetkisi";

export async function grantPeerReviewAction(input: unknown): Promise<ActionResult<{ userId: string }>> {
  const supabase = lazyClient();

  const result = await grantPeerReview(input, {
    authorize: async () => authorizePeerReview(await supabase(), "create"),

    async grant(userId) {
      check(await (await supabase()).schema("deg360").rpc("grant_peer_review", { p_user_id: userId }));
    },

    logError: logTo("grantPeerReviewAction"),
  });

  if (result.ok) revalidatePath(PAGE_PATH);
  return result;
}

export async function revokePeerReviewAction(input: unknown): Promise<ActionResult<{ userId: string }>> {
  const supabase = lazyClient();

  const result = await revokePeerReview(input, {
    authorize: async () => authorizePeerReview(await supabase(), "update"),

    async revoke(userId, reason) {
      check(
        await (await supabase())
          .schema("deg360")
          .rpc("revoke_peer_review", reason ? { p_user_id: userId, p_reason: reason } : { p_user_id: userId }),
      );
    },

    logError: logTo("revokePeerReviewAction"),
  });

  if (result.ok) revalidatePath(PAGE_PATH);
  return result;
}

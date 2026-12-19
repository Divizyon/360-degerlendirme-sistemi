// Yetki talebi akışları (CU-z8r3fedk9n). Saf: Supabase bağlantısı actions.ts'dedir.
// Sıra (AGENTS.md): oturum ve rol/izin kontrolü → Zod doğrulaması → veritabanı fonksiyonu.
import type { ActionResult } from "@/lib/action-result";

import { ACCESS_REQUEST_MESSAGES, isKnownAccessRequestDbError, mapAccessRequestDbError } from "./rules";
import { cancelAccessRequestSchema, decideAccessRequestSchema, requestAccessSchema } from "./schemas";

export type AuthorizeResult = { ok: true; userId: string } | { ok: false; message: string };

type Base = { authorize(): Promise<AuthorizeResult>; logError?(error: unknown): void };

export interface RequestAccessDeps extends Base {
  request(note: string | undefined): Promise<void>;
}
export interface CancelAccessRequestDeps extends Base {
  cancel(requestId: string): Promise<void>;
}
export interface DecideAccessRequestDeps extends Base {
  /** Talep sahibi; kendi talebine karar vermeyi veritabanından önce burada da reddetmek için. Bulunamazsa null. */
  requesterOf(requestId: string): Promise<string | null>;
  decide(requestId: string, approve: boolean, note: string | undefined): Promise<void>;
}

function firstIssue(issues: readonly { message: string }[], fallback: string): string {
  return issues[0]?.message ?? fallback;
}

function fail(deps: Base, error: unknown, fallback: string, onRuleError?: string): { ok: false; message: string } {
  if (!isKnownAccessRequestDbError(error)) deps.logError?.(error);
  return { ok: false, message: mapAccessRequestDbError(error, fallback, onRuleError) };
}

export async function requestAccess(input: unknown, deps: RequestAccessDeps): Promise<ActionResult<null>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;
    const parsed = requestAccessSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: firstIssue(parsed.error.issues, ACCESS_REQUEST_MESSAGES.requestFailed) };
    }
    await deps.request(parsed.data.note);
    return { ok: true, data: null };
  } catch (error) {
    return fail(deps, error, ACCESS_REQUEST_MESSAGES.requestFailed);
  }
}

export async function cancelAccessRequest(input: unknown, deps: CancelAccessRequestDeps): Promise<ActionResult<null>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;
    const parsed = cancelAccessRequestSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: firstIssue(parsed.error.issues, ACCESS_REQUEST_MESSAGES.cancelFailed) };
    }
    await deps.cancel(parsed.data.requestId);
    return { ok: true, data: null };
  } catch (error) {
    return fail(deps, error, ACCESS_REQUEST_MESSAGES.cancelFailed, ACCESS_REQUEST_MESSAGES.notPending);
  }
}

export async function decideAccessRequest(
  input: unknown,
  deps: DecideAccessRequestDeps,
): Promise<ActionResult<{ approved: boolean }>> {
  try {
    const auth = await deps.authorize();
    if (!auth.ok) return auth;
    const parsed = decideAccessRequestSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: firstIssue(parsed.error.issues, ACCESS_REQUEST_MESSAGES.decideFailed) };
    }
    const requester = await deps.requesterOf(parsed.data.requestId);
    if (requester === null) return { ok: false, message: ACCESS_REQUEST_MESSAGES.notFound };
    if (requester === auth.userId) return { ok: false, message: ACCESS_REQUEST_MESSAGES.selfDecision };

    await deps.decide(parsed.data.requestId, parsed.data.approve, parsed.data.note);
    return { ok: true, data: { approved: parsed.data.approve } };
  } catch (error) {
    // P0001: talep artık beklemiyor ya da onayda yetki verilemedi (kişi program ekibinden çıkmış, zaten yetkili).
    return fail(deps, error, ACCESS_REQUEST_MESSAGES.decideFailed, ACCESS_REQUEST_MESSAGES.notPending);
  }
}

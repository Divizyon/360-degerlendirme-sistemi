// Dönem kapsamına katılımcı ekleme ve kapsamdan çıkarma akışı (CU-z8r3federh).
// Saf kurallar: Supabase bağlantısı actions.ts'dedir.
//
// Sıra (AGENTS.md): oturum ve izin kontrolü → Zod doğrulaması → dönem ve kapsam durumu kontrolü → RPC.
// Durum kontrolü, "dönem aktif değil" ve "zaten kapsamda" gibi durumları veritabanı metnine bakmadan
// net Türkçe mesajla söylemek içindir; veritabanı fonksiyonu aynı kuralları ayrıca uygular.
import type { ActionResult } from "@/lib/action-result";
import type { DbPeriodStatus } from "@/lib/status-labels";

import { getScopeAvailability, isKnownScopeDbError, mapScopeDbError, PERIOD_SCOPE_MESSAGES } from "./rules";
import { addParticipantSchema, removeParticipantSchema } from "./schemas";

export type AuthorizeScopeResult = { ok: true; userId: string } | { ok: false; message: string };

export type ScopePeriodState = {
  source: string;
  teamId: number | null;
  status: DbPeriodStatus;
};

/** Kapsam satırı: removedAt dolu ise katılımcı daha önce çıkarılmış. */
export type ScopeRowState = { removedAt: string | null };

export interface ManageScopeDeps {
  /** period_participants için create (ekle) ya da update (çıkar) izni. */
  authorize(action: "create" | "update", input: unknown): Promise<AuthorizeScopeResult>;
  getPeriod(periodId: string): Promise<ScopePeriodState | null>;
  getScopeRow(periodId: string, participantId: string): Promise<ScopeRowState | null>;
  add(periodId: string, participantId: string): Promise<void>;
  remove(periodId: string, participantId: string, reason: string | undefined): Promise<void>;
  logError?(error: unknown): void;
}

export type AddParticipantData = { periodId: string; participantId: string; readded: boolean };

function firstIssueMessage(issues: readonly { message: string }[], fallback: string): string {
  return issues[0]?.message ?? fallback;
}

/** Dönem var ve kapsamı düzenlenebilir durumda mı; değilse kullanıcıya söylenecek mesaj. */
async function checkEditable(deps: ManageScopeDeps, periodId: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const period = await deps.getPeriod(periodId);
  if (period === null) return { ok: false, message: PERIOD_SCOPE_MESSAGES.periodNotFound };
  const availability = getScopeAvailability(period);
  if (availability.kind !== "editable") return { ok: false, message: availability.reason };
  return { ok: true };
}

export async function addPeriodParticipant(
  input: unknown,
  deps: ManageScopeDeps,
): Promise<ActionResult<AddParticipantData>> {
  try {
    const auth = await deps.authorize("create", input);
    if (!auth.ok) return auth;

    const parsed = addParticipantSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: firstIssueMessage(parsed.error.issues, PERIOD_SCOPE_MESSAGES.addFailed) };
    }
    const { periodId, participantId } = parsed.data;

    const editable = await checkEditable(deps, periodId);
    if (!editable.ok) return editable;

    const row = await deps.getScopeRow(periodId, participantId);
    if (row !== null && row.removedAt === null) {
      return { ok: false, message: PERIOD_SCOPE_MESSAGES.alreadyInScope };
    }

    await deps.add(periodId, participantId);
    return { ok: true, data: { periodId, participantId, readded: row !== null } };
  } catch (error) {
    if (!isKnownScopeDbError(error)) deps.logError?.(error);
    return { ok: false, message: mapScopeDbError(error, PERIOD_SCOPE_MESSAGES.addFailed) };
  }
}

export async function removePeriodParticipant(
  input: unknown,
  deps: ManageScopeDeps,
): Promise<ActionResult<{ periodId: string; participantId: string }>> {
  try {
    const auth = await deps.authorize("update", input);
    if (!auth.ok) return auth;

    const parsed = removeParticipantSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: firstIssueMessage(parsed.error.issues, PERIOD_SCOPE_MESSAGES.removeFailed) };
    }
    const { periodId, participantId, reason } = parsed.data;

    const editable = await checkEditable(deps, periodId);
    if (!editable.ok) return editable;

    const row = await deps.getScopeRow(periodId, participantId);
    if (row === null || row.removedAt !== null) {
      return { ok: false, message: PERIOD_SCOPE_MESSAGES.notInScope };
    }

    await deps.remove(periodId, participantId, reason);
    return { ok: true, data: { periodId, participantId } };
  } catch (error) {
    if (!isKnownScopeDbError(error)) deps.logError?.(error);
    return { ok: false, message: mapScopeDbError(error, PERIOD_SCOPE_MESSAGES.removeFailed) };
  }
}

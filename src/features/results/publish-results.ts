// Program ekibinin onaylanmış dönem sonuçlarını yayımlaması (US 3.1.6). Yalnızca kurallar; gerçek `deps` actions.ts'dedir.
// Yayın tek sorguda yazılır (`status = 'closed' and result_status = 'approved'`), böylece iki kişi aynı anda
// yayımlasa bile yalnızca biri başarılı olur (AC1, AC3).
// results_published bildirimini yalnız veritabanı yazar (periods_notify_results_published tetikleyicisi, aynı
// işlemde). Uygulama bildirim eklemez; eklerse katılımcı aynı bildirimi iki kez alır (PR #204).
import { z } from "zod";

import type { PeriodAuthorization } from "@/features/period/period-access";
import type { ActionResult } from "@/lib/action-result";

import { RESULT_MESSAGES } from "./messages";

export type PublishSummary = { id: string };

export interface PublishResultsDeps {
  /** Oturum ve `periods.update` izni (lib/auth requirePermission). Ret orada bir kez kaydedilir; `periodId` tarayıcıdan gelen ham değerdir (US 3.2.3 AC3). */
  authorize(periodId: unknown): Promise<PeriodAuthorization>;
  /**
   * Dönem kapalı ve sonucu onaylıysa result_status = 'published' ve published_at yazar.
   * Hiçbir satır değişmediyse (dönem yok, görünmüyor ya da onaylı değil) null döner.
   */
  publishPeriodResults(periodId: string): Promise<{ id: string } | null>;
  /** Teknik ayrıntı yalnızca sunucu günlüğüne yazılır; kullanıcıya gösterilmez. */
  logError?(error: unknown): void;
}

// load-results.ts ile aynı: tohum verisindeki kimlikler de geçer.
const periodIdSchema = z.guid();

export async function publishResults(
  periodId: unknown,
  deps: PublishResultsDeps,
): Promise<ActionResult<PublishSummary>> {
  try {
    // 1. Oturum ve yetki, veritabanına dokunmadan önce.
    // Ret lib/auth'ta "publish_results" adıyla bir kez kaydedilir (US 3.2.3 AC3).
    const auth = await deps.authorize(periodId);
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. Kimlik tarayıcıdan gelir; uuid değilse dönem olamaz.
    const id = periodIdSchema.safeParse(periodId);
    if (!id.success) return { ok: false, message: RESULT_MESSAGES.periodNotFound };

    // 3. Yayın: yalnızca kapanmış ve onaylanmış dönem (AC1, AC3).
    // Bildirim (AC3) aynı güncellemede veritabanı tetikleyicisiyle yazılır.
    const published = await deps.publishPeriodResults(id.data);
    if (!published) return { ok: false, message: RESULT_MESSAGES.publishNotAllowed };
    return { ok: true, data: { id: published.id } };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: RESULT_MESSAGES.unexpected };
  }
}

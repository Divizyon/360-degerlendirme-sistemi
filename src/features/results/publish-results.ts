// Program ekibinin onaylanmış dönem sonuçlarını yayımlaması (US 3.1.6). Yalnızca kurallar; gerçek `deps` actions.ts'dedir.
// Yayın tek sorguda yazılır (`status = 'closed' and result_status = 'approved'`), böylece iki kişi aynı anda
// yayımlasa bile yalnızca biri başarılı olur ve bildirimler bir kez gider (AC1, AC3).
// Bildirim yayından sonra yazılır; bildirim hatası yayını geri almaz, kullanıcıya uyarı olarak döner.
// Her yayımlama kişi başına bir bildirim yazar. Yayından kaldırılıp yeniden yayımlanan dönemde, önceki bildirimi olan
// kişiye de yenisi gider (CU-z8r3fedfq9). Mükerrer bildirimi yukarıdaki tek sorgu önler: ikinci istek yayımlayamaz.
import { z } from "zod";

import type { PeriodAuthorization } from "@/features/period/period-access";
import type { ActionResult } from "@/lib/action-result";

import { RESULT_MESSAGES } from "./messages";

export type PublishSummary = {
  id: string;
  /**
   * Bu yayımlamada bildirim eklenen katılımcı sayısı.
   * Bildirimler gönderilemediyse null.
   */
  notifiedCount: number | null;
  /** Yayın oldu ama bildirim gitmediyse kullanıcıya gösterilecek uyarı. */
  warning: string | null;
};

export interface PublishResultsDeps {
  /** Oturum ve `periods.update` izni (lib/auth requirePermission). Ret orada bir kez kaydedilir; `periodId` tarayıcıdan gelen ham değerdir (US 3.2.3 AC3). */
  authorize(periodId: unknown): Promise<PeriodAuthorization>;
  /**
   * Dönem kapalı ve sonucu onaylıysa result_status = 'published' ve published_at yazar.
   * Hiçbir satır değişmediyse (dönem yok, görünmüyor ya da onaylı değil) null döner.
   */
  publishPeriodResults(periodId: string): Promise<{ id: string } | null>;
  /** Dönemde değerlendirilen katılımcılar: kaldırılmamış atamaların ratee_id'si (tekrar edebilir). */
  listParticipantIds(periodId: string): Promise<string[]>;
  /** deg360.notifications'a kind = 'results_published' satırları ekler. */
  insertResultsPublishedNotifications(periodId: string, userIds: string[]): Promise<void>;
  /** Teknik ayrıntı yalnızca sunucu günlüğüne yazılır; kullanıcıya gösterilmez. */
  logError?(error: unknown): void;
}

// load-results.ts ile aynı: tohum verisindeki kimlikler de geçer.
const periodIdSchema = z.guid();

export async function publishResults(
  periodId: unknown,
  deps: PublishResultsDeps,
): Promise<ActionResult<PublishSummary>> {
  let published: { id: string } | null;
  try {
    // 1. Oturum ve yetki, veritabanına dokunmadan önce.
    // Ret lib/auth'ta "publish_results" adıyla bir kez kaydedilir (US 3.2.3 AC3).
    const auth = await deps.authorize(periodId);
    if (!auth.ok) return { ok: false, message: auth.message };

    // 2. Kimlik tarayıcıdan gelir; uuid değilse dönem olamaz.
    const id = periodIdSchema.safeParse(periodId);
    if (!id.success) return { ok: false, message: RESULT_MESSAGES.periodNotFound };

    // 3. Yayın: yalnızca kapanmış ve onaylanmış dönem (AC1, AC3).
    published = await deps.publishPeriodResults(id.data);
    if (!published) return { ok: false, message: RESULT_MESSAGES.publishNotAllowed };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: RESULT_MESSAGES.unexpected };
  }

  // 4. Katılımcılara bildirim (AC3). Yayın yapıldı; buradaki hata yayını geri almaz.
  // Birden çok ataması olan katılımcıya tek bildirim gider.
  try {
    const participantIds = [...new Set(await deps.listParticipantIds(published.id))];
    if (participantIds.length > 0) await deps.insertResultsPublishedNotifications(published.id, participantIds);
    return { ok: true, data: { id: published.id, notifiedCount: participantIds.length, warning: null } };
  } catch (error) {
    deps.logError?.(error);
    return {
      ok: true,
      data: { id: published.id, notifiedCount: null, warning: RESULT_MESSAGES.notificationsFailed },
    };
  }
}

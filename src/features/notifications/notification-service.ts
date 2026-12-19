// Bildirim ve tercih okuma/yazma akışları (CU-z8r3fedk9n). Saf: Supabase bağlantısı bağımlılık olarak verilir
// (data.ts, actions.ts). Sıra: oturum/rol kontrolü → doğrulama → RPC → ActionResult. RPC'ler auth.uid() ile süzer.
import { z } from "zod";

import type { ActionResult } from "@/lib/action-result";

import {
  BELL_LIMIT,
  countUnread,
  filterNotifications,
  NOTIFICATION_MESSAGES as M,
  PAGE_LIMIT,
  preferencesSchema,
  toNotificationItems,
  toPreferenceArgs,
  toPreferences,
  type NotificationFilter,
  type NotificationItem,
  type NotificationPreferences,
} from "./notifications";

export type AuthorizeResult = { ok: true; userId: string } | { ok: false; message: string };

type Base = {
  authorize(): Promise<AuthorizeResult>;
  logError?(error: unknown): void;
};

export type BellData = { unreadCount: number; items: NotificationItem[] };

export async function loadBell(
  deps: Base & { countUnread(): Promise<unknown>; list(limit: number): Promise<unknown> },
): Promise<ActionResult<BellData>> {
  const auth = await deps.authorize();
  if (!auth.ok) return auth;
  try {
    const [rawCount, rawRows] = await Promise.all([deps.countUnread(), deps.list(BELL_LIMIT)]);
    const unreadCount = z.coerce.number().int().nonnegative().catch(0).parse(rawCount);
    return { ok: true, data: { unreadCount, items: toNotificationItems(rawRows) } };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: M.loadFailed };
  }
}

export async function loadUnreadCount(
  deps: Base & { countUnread(): Promise<unknown> },
): Promise<ActionResult<number>> {
  const auth = await deps.authorize();
  if (!auth.ok) return auth;
  try {
    const unreadCount = z.coerce.number().int().nonnegative().catch(0).parse(await deps.countUnread());
    return { ok: true, data: unreadCount };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: M.loadFailed };
  }
}

export type NotificationsPageData = {
  filter: NotificationFilter;
  items: NotificationItem[];
  totalCount: number;
  unreadCount: number;
};

export async function loadNotificationsPage(
  filter: NotificationFilter,
  deps: Base & { list(limit: number): Promise<unknown> },
): Promise<ActionResult<NotificationsPageData>> {
  const auth = await deps.authorize();
  if (!auth.ok) return auth;
  try {
    const all = toNotificationItems(await deps.list(PAGE_LIMIT));
    return {
      ok: true,
      data: { filter, items: filterNotifications(all, filter), totalCount: all.length, unreadCount: countUnread(all) },
    };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: M.loadFailed };
  }
}

const notificationIdSchema = z.guid({ error: M.invalidId });

export async function markNotificationRead(
  input: unknown,
  deps: Base & { markRead(id: string): Promise<unknown> },
): Promise<ActionResult<null>> {
  const auth = await deps.authorize();
  if (!auth.ok) return auth;
  const parsed = notificationIdSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: M.invalidId };
  try {
    // Başkasının ya da olmayan bildirimde RPC false döner; ekran yenilenince doğru hâl görünür.
    await deps.markRead(parsed.data);
    return { ok: true, data: null };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: M.markFailed };
  }
}

export async function markAllNotificationsRead(
  deps: Base & { markAllRead(): Promise<unknown> },
): Promise<ActionResult<{ count: number }>> {
  const auth = await deps.authorize();
  if (!auth.ok) return auth;
  try {
    const count = z.coerce.number().int().nonnegative().catch(0).parse(await deps.markAllRead());
    return { ok: true, data: { count } };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: M.markFailed };
  }
}

export async function loadPreferences(
  deps: Base & { get(): Promise<unknown> },
): Promise<ActionResult<NotificationPreferences>> {
  const auth = await deps.authorize();
  if (!auth.ok) return auth;
  try {
    return { ok: true, data: toPreferences(await deps.get()) };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: M.preferencesLoadFailed };
  }
}

export async function savePreferences(
  input: unknown,
  deps: Base & { set(args: ReturnType<typeof toPreferenceArgs>): Promise<unknown> },
): Promise<ActionResult<NotificationPreferences>> {
  const auth = await deps.authorize();
  if (!auth.ok) return auth;
  const parsed = preferencesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: M.preferencesSaveFailed };
  try {
    return { ok: true, data: toPreferences(await deps.set(toPreferenceArgs(parsed.data))) };
  } catch (error) {
    deps.logError?.(error);
    return { ok: false, message: M.preferencesSaveFailed };
  }
}

"use server";

// Bildirim ve tercih Server Action'ları (CU-z8r3fedk9n). Her action önce oturum ve rol kontrolü yapar
// (requireRole, bütün roller: herkes yalnız kendi bildirimini ve tercihini görür/değiştirir).
// Yazma yalnız veritabanı fonksiyonlarıyla; tabloya doğrudan yazma yok.
import "server-only";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/action-result";
import { requireRole, type ServerClient } from "@/lib/auth/guard";
import { ROLES } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

import {
  loadBell,
  markAllNotificationsRead,
  markNotificationRead,
  savePreferences,
  type AuthorizeResult,
  type BellData,
} from "./notification-service";
import type { NotificationPreferences } from "./notifications";
import { callDeg360Rpc, check } from "./rpc-types";

const NOTIFICATIONS_PATH = "/bildirimler";
const SETTINGS_PATH = "/ayarlar";

function lazyClient() {
  let client: Promise<ServerClient> | undefined;
  return () => (client ??= createClient());
}

const logTo = (label: string) => (error: unknown) => console.error(`[${label}]`, error);

async function authorizeAnyRole(supabase: ServerClient): Promise<AuthorizeResult> {
  const auth = await requireRole(ROLES, { supabase });
  return auth.ok ? { ok: true, userId: auth.user.id } : { ok: false, message: auth.message };
}

/** Zil paneli: okunmamış sayı ve son bildirimler. Panel açılınca ve sayfa değişince çağrılır (Realtime yok). */
export async function getNotificationBellAction(): Promise<ActionResult<BellData>> {
  const supabase = lazyClient();
  return loadBell({
    authorize: async () => authorizeAnyRole(await supabase()),
    countUnread: async () => check(await callDeg360Rpc(await supabase(), "count_my_unread_notifications")),
    list: async (limit) => check(await callDeg360Rpc(await supabase(), "list_my_notifications", { p_limit: limit })),
    logError: logTo("getNotificationBellAction"),
  });
}

export async function markNotificationReadAction(notificationId: unknown): Promise<ActionResult<null>> {
  const supabase = lazyClient();
  const result = await markNotificationRead(notificationId, {
    authorize: async () => authorizeAnyRole(await supabase()),
    markRead: async (id) => check(await callDeg360Rpc(await supabase(), "mark_notification_read", { p_id: id })),
    logError: logTo("markNotificationReadAction"),
  });
  if (result.ok) revalidatePath(NOTIFICATIONS_PATH);
  return result;
}

export async function markAllNotificationsReadAction(): Promise<ActionResult<{ count: number }>> {
  const supabase = lazyClient();
  const result = await markAllNotificationsRead({
    authorize: async () => authorizeAnyRole(await supabase()),
    markAllRead: async () => check(await callDeg360Rpc(await supabase(), "mark_all_notifications_read")),
    logError: logTo("markAllNotificationsReadAction"),
  });
  if (result.ok) revalidatePath(NOTIFICATIONS_PATH);
  return result;
}

export async function savePreferencesAction(input: unknown): Promise<ActionResult<NotificationPreferences>> {
  const supabase = lazyClient();
  const result = await savePreferences(input, {
    authorize: async () => authorizeAnyRole(await supabase()),
    set: async (args) => check(await callDeg360Rpc(await supabase(), "set_my_preferences", args)),
    logError: logTo("savePreferencesAction"),
  });
  if (result.ok) revalidatePath(SETTINGS_PATH);
  return result;
}

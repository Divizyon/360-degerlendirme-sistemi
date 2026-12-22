// Bildirimler ve Ayarlar sayfalarının verisi (CU-z8r3fedk9n). Normal sunucu client'ı; RPC'ler yalnız oturumdaki
// kullanıcının kendi bildirimlerini ve tercihlerini döndürür (auth.uid()).
import "server-only";

import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { requireRole, type ServerClient } from "@/lib/auth/guard";
import { ROLES } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

import {
  loadNotificationsPage,
  loadPreferences,
  loadUnreadCount,
  type AuthorizeResult,
  type NotificationsPageData,
} from "./notification-service";
import type { NotificationFilter, NotificationPreferences } from "./notifications";
import { callDeg360Rpc, check } from "./rpc-types";

function lazyClient() {
  let client: Promise<ServerClient> | undefined;
  return () => (client ??= createClient());
}

const logTo = (label: string) => (error: unknown) => console.error(`[${label}]`, error);

async function authorizeAnyRole(supabase: ServerClient, resource?: string): Promise<AuthorizeResult> {
  const auth = await requireRole(ROLES, resource ? { supabase, audit: { resource } } : { supabase });
  return auth.ok ? { ok: true, userId: auth.user.id } : { ok: false, message: auth.message };
}

export async function getUnreadNotificationCount(): Promise<ActionResult<number>> {
  await connection();
  const supabase = lazyClient();
  return loadUnreadCount({
    authorize: async () => authorizeAnyRole(await supabase()),
    countUnread: async () => check(await callDeg360Rpc(await supabase(), "count_my_unread_notifications")),
    logError: logTo("getUnreadNotificationCount"),
  });
}

export async function getNotificationsPageData(
  filter: NotificationFilter,
): Promise<ActionResult<NotificationsPageData>> {
  await connection();
  const supabase = lazyClient();
  return loadNotificationsPage(filter, {
    authorize: async () => authorizeAnyRole(await supabase(), "notifications_page"),
    list: async (limit) => check(await callDeg360Rpc(await supabase(), "list_my_notifications", { p_limit: limit })),
    logError: logTo("getNotificationsPageData"),
  });
}

export async function getPreferencesPageData(): Promise<ActionResult<NotificationPreferences>> {
  await connection();
  const supabase = lazyClient();
  return loadPreferences({
    authorize: async () => authorizeAnyRole(await supabase(), "settings_page"),
    get: async () => check(await callDeg360Rpc(await supabase(), "get_my_preferences")),
    logError: logTo("getPreferencesPageData"),
  });
}

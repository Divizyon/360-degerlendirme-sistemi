"use client";

// One source for the top-bar bells (phone and desktop bar): the unread count is read once on the server with the
// page, so the badge does not wait for a request from the browser; both bells share it and the opened list.
import { usePathname } from "next/navigation";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import type { ActionResult } from "@/lib/action-result";

import { getNotificationBellAction } from "./actions";
import type { BellData } from "./notification-service";

export type BellState = { data: BellData; now: Date } | { error: string } | null;

type BellContextValue = {
  /** Null until known. */
  unreadCount: number | null;
  state: BellState;
  refresh: () => Promise<void>;
};

const BellContext = createContext<BellContextValue | null>(null);

async function fetchBellState(): Promise<Exclude<BellState, null>> {
  try {
    const result = await getNotificationBellAction();
    return result.ok ? { data: result.data, now: new Date() } : { error: result.message };
  } catch {
    return { error: "Bildirimler yüklenemedi." };
  }
}

export function NotificationBellProvider({
  initialUnreadCount,
  children,
}: {
  initialUnreadCount: Promise<ActionResult<number>>;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const [state, setState] = useState<BellState>(null);
  // The page the server count belongs to; other pages read the count again.
  const countedPath = useRef(pathname);
  // Only the newest answer counts, so a slow older one cannot bring back an old number.
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++latest.current;
    const next = await fetchBellState();
    if (request !== latest.current) return;
    setState(next);
    if ("data" in next) setUnreadCount(next.data.unreadCount);
  }, []);

  useEffect(() => {
    const request = ++latest.current;
    initialUnreadCount.then(
      (result) => {
        if (request === latest.current && result.ok) setUnreadCount(result.data);
      },
      // Without the count there is no badge; opening the panel reads it again.
      () => undefined,
    );
  }, [initialUnreadCount]);

  // No Realtime: the count is read again when the page changes.
  useEffect(() => {
    if (countedPath.current === pathname) return;
    countedPath.current = pathname;
    void refresh();
  }, [pathname, refresh]);

  const value = useMemo(() => ({ unreadCount, state, refresh }), [unreadCount, state, refresh]);
  return <BellContext value={value}>{children}</BellContext>;
}

export function useNotificationBell(): BellContextValue {
  const value = use(BellContext);
  if (!value) throw new Error("NotificationBell must be inside NotificationBellProvider");
  return value;
}

"use client";

// US 4.1.2 – live remaining time in the task list.
// `ServerClockProvider` keeps one clock for the whole list that follows the
// server's time (AC2) and ticks while the page is open. `RemainingTimeText`
// shows one task's remaining time, or "Dönem kapandı" when it has run out (AC4).

import { createContext, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Hourglass, Lock } from "lucide-react";

import type { DbPeriodStatus } from "./assigned-evaluations";
import { createServerClock, deriveRemainingTime } from "./remaining-time";

/** How often the text is updated. The text shows minutes, so this is enough. */
const TICK_MS = 15 * 1000;
/** After the tab was hidden this long, the list is read again on return. */
const STALE_AFTER_HIDDEN_MS = 60 * 1000;

const ServerNowContext = createContext<number | null>(null);

/**
 * `serverNow` is the server's time when the page was made. The first render
 * uses it as is, so the server and the browser draw the same text. After that
 * the clock runs on in the browser with the device's offset removed.
 *
 * `deadlines` are the end times on the page. When one of them passes while the
 * page is open, the list is read again (router.refresh), so a period that was
 * extended in the meantime shows its new end time (AC3). It is also read again
 * when the user comes back to a tab that was hidden for a while.
 */
export function ServerClockProvider({
  serverNow,
  deadlines,
  children,
}: {
  serverNow: string;
  deadlines: readonly string[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [nowMs, setNowMs] = useState(() => Date.parse(serverNow));
  const deadlinesKey = deadlines.join("|");

  useEffect(() => {
    // A new serverNow (after a refresh) restarts the clock with a fresh offset.
    const clock = createServerClock(serverNow, Date.now());
    const deadlineMs = deadlinesKey
      .split("|")
      .map((value) => Date.parse(value))
      .filter((value) => !Number.isNaN(value));
    let lastNow = clock();
    let hiddenAt: number | null = null;

    function tick() {
      const now = clock();
      const passed = deadlineMs.some((end) => end > lastNow && end <= now);
      lastNow = now;
      setNowMs(now);
      if (passed) router.refresh();
    }

    function onVisibilityChange() {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      const wasHiddenLong = hiddenAt !== null && Date.now() - hiddenAt >= STALE_AFTER_HIDDEN_MS;
      hiddenAt = null;
      tick();
      if (wasHiddenLong) router.refresh();
    }

    tick();
    const interval = window.setInterval(tick, TICK_MS);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [serverNow, deadlinesKey, router]);

  return <ServerNowContext.Provider value={nowMs}>{children}</ServerNowContext.Provider>;
}

function useServerNow(): number {
  const nowMs = useContext(ServerNowContext);
  if (nowMs === null) {
    throw new Error("RemainingTimeText must be used inside ServerClockProvider.");
  }
  return nowMs;
}

export function RemainingTimeText({
  endsAt,
  periodStatus,
}: {
  endsAt: string;
  periodStatus: DbPeriodStatus;
}) {
  const nowMs = useServerNow();
  // No live region on purpose: the text changes every minute and should not
  // be announced each time.
  const remaining = deriveRemainingTime(endsAt, periodStatus, nowMs);

  if (remaining.kind === "closed") {
    return (
      <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
        <Lock className="size-3.5" aria-hidden="true" />
        {remaining.label}
      </span>
    );
  }

  const Icon = remaining.isUrgent ? AlertTriangle : Hourglass;
  const colorClass = remaining.isUrgent
    ? "text-[var(--status-warning-fg)]"
    : "text-[var(--text-primary)]";

  return (
    <span className={`inline-flex items-center gap-1.5 font-medium ${colorClass}`}>
      <Icon className="size-3.5" aria-hidden="true" />
      {remaining.label}
    </span>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { getCurrentRole } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import type { Role } from "@/lib/auth/roles";

import { AppLogo } from "./app-logo";
import { AppNav } from "./app-nav";
import {
  createPendingEvaluationCountPromise,
  type AssignedEvaluationsForBadge,
} from "./pending-badge";
import { createPeerReviewAccessPromise } from "./peer-review-lock";
import { SignOutButton } from "./sign-out-button";
import { ThemeToggle } from "./theme-toggle";

type AppShellProps = {
  loadAssignedEvaluations: () => Promise<ActionResult<AssignedEvaluationsForBadge>>;
  /** Unread notification count for the sidebar Bildirimler badge (same RPC as the top-bar bell). */
  loadUnreadNotificationCount?: () => Promise<ActionResult<number>>;
  /** Top-bar bell (notifications feature), rendered only for a signed-in user with a role. */
  notificationBell?: ReactNode;
  /** Top-bar search box (search feature), rendered only for a signed-in user with a role. */
  searchBox?: ReactNode;
};

export async function AppShell({
  loadAssignedEvaluations,
  loadUnreadNotificationCount,
  notificationBell,
  searchBox,
}: AppShellProps) {
  // Per-request session read: stop build prerender here under cacheComponents.
  await connection();

  // Only decides what to show, so it uses getCurrentRole, which does not
  // write to audit_log. Pages and actions do the logged role check.
  let current: { status: "signed-out" } | { status: "no-role" } | { status: "ok"; role: Role; userName: string | null };
  try {
    const role = await getCurrentRole();
    if (role.status === "ok") {
      const supabase = await createClient();
      const { data } = await supabase.auth.getUser();
      current = {
        status: "ok",
        role: role.role,
        userName: data.user ? await readUserName(supabase, data.user.id) : null,
      };
    } else {
      current = { status: role.status };
    }
  } catch (error) {
    console.error("[AppShell]", error);
    current = { status: "signed-out" as const };
  }

  if (current.status === "ok") {
    const pendingEvaluationCountPromise = createPendingEvaluationCountPromise(
      current.role,
      loadAssignedEvaluations,
    );
    const unreadNotificationCountPromise = loadUnreadNotificationCount
      ? loadUnreadNotificationCount()
          .then((result) => (result.ok && result.data > 0 ? result.data : 0))
          .catch((error: unknown) => {
            console.error("[AppShell] unread notifications", error);
            return 0;
          })
      : null;
    // Menu lock only (prototype): the records page still does the real access check.
    const peerReviewAccessPromise = createPeerReviewAccessPromise(current.role, async () => {
      const supabase = await createClient();
      const { data, error } = await supabase.schema("deg360").rpc("has_peer_review_access");
      if (error) throw new Error(error.message);
      return data === true;
    });

    return (
      <AppNav
        role={current.role}
        userName={current.userName}
        pendingEvaluationCountPromise={pendingEvaluationCountPromise}
        unreadNotificationCountPromise={unreadNotificationCountPromise}
        peerReviewAccessPromise={peerReviewAccessPromise}
        notificationBell={notificationBell}
        searchBox={searchBox}
      />
    );
  }

  if (current.status === "no-role") {
    return (
      <header
        data-app-nav="no-role"
        className="border-b border-[var(--border-default)] bg-[var(--bg-surface)]"
      >
        <div className="flex min-h-14 w-full max-w-[1200px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <Link href="/giris" className="shrink-0">
            <AppLogo variant="light" />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <SignOutButton />
          </div>
        </div>
      </header>
    );
  }

  return (
    <header
      data-app-nav="signed-out"
      className="border-b border-[var(--border-default)] bg-[var(--bg-surface)]"
    >
      <div className="flex min-h-14 w-full max-w-[1200px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/giris" className="shrink-0">
          <AppLogo variant="light" />
        </Link>
        <ThemeToggle />
      </div>
    </header>
  );
}

/** Name for the user button (ortak.users); null when it cannot be read. Display only. */
async function readUserName(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<string | null> {
  try {
    const { data, error } = await supabase
      .schema("ortak")
      .from("users")
      .select("name, surname")
      .eq("id", userId)
      .maybeSingle();
    if (error || !data) return null;
    const name = `${data.name ?? ""} ${data.surname ?? ""}`.trim();
    return name || null;
  } catch (error) {
    console.error("[AppShell] user name", error);
    return null;
  }
}

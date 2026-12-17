import Link from "next/link";
import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { getCurrentRole } from "@/lib/auth/guard";

import { AppLogo } from "./app-logo";
import { AppNav } from "./app-nav";
import {
  createPendingEvaluationCountPromise,
  type AssignedEvaluationsForBadge,
} from "./pending-badge";
import { SignOutButton } from "./sign-out-button";

type AppShellProps = {
  loadAssignedEvaluations: () => Promise<ActionResult<AssignedEvaluationsForBadge>>;
};

export async function AppShell({ loadAssignedEvaluations }: AppShellProps) {
  // Per-request session read: stop build prerender here under cacheComponents.
  await connection();

  // Only decides what to show, so it uses getCurrentRole, which does not
  // write to audit_log. Pages and actions do the logged role check.
  let current;
  try {
    current = await getCurrentRole();
  } catch (error) {
    console.error("[AppShell]", error);
    current = { status: "signed-out" as const };
  }

  if (current.status === "ok") {
    const pendingEvaluationCountPromise = createPendingEvaluationCountPromise(
      current.role,
      loadAssignedEvaluations,
    );

    return (
      <AppNav
        role={current.role}
        pendingEvaluationCountPromise={pendingEvaluationCountPromise}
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
          <SignOutButton />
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
      </div>
    </header>
  );
}

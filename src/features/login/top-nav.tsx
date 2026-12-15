import type * as React from "react";
import Link from "next/link";
import { connection } from "next/server";

import type { ActionResult } from "@/lib/action-result";
import { getCurrentRole } from "@/lib/auth/guard";

import { AppLogo } from "./app-logo";
import { AppNav } from "./app-nav";
import {
  resolvePendingEvaluationCount,
  type AssignedEvaluationsCounts,
} from "./pending-badge";
import { SignOutButton } from "./sign-out-button";

type AppShellProps = {
  children: React.ReactNode;
  loadAssignedEvaluations: () => Promise<ActionResult<AssignedEvaluationsCounts>>;
};

export async function AppShell({ children, loadAssignedEvaluations }: AppShellProps) {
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
    const pendingEvaluationCount = await resolvePendingEvaluationCount(
      current.role,
      loadAssignedEvaluations,
    );

    return (
      <AppNav role={current.role} pendingEvaluationCount={pendingEvaluationCount}>
        {children}
      </AppNav>
    );
  }

  if (current.status === "no-role") {
    return (
      <div className="flex min-h-screen flex-1 flex-col">
        <header className="border-b border-[var(--border-default)] bg-[var(--bg-surface)]">
          <div className="flex min-h-14 w-full max-w-[1200px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
            <Link href="/giris" className="shrink-0">
              <AppLogo variant="light" />
            </Link>
            <SignOutButton />
          </div>
        </header>
        <div className="flex w-full max-w-[1200px] flex-1 flex-col px-4 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-1 flex-col">
      <header className="border-b border-[var(--border-default)] bg-[var(--bg-surface)]">
        <div className="flex min-h-14 w-full max-w-[1200px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <Link href="/giris" className="shrink-0">
            <AppLogo variant="light" />
          </Link>
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col px-4 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
        {children}
      </div>
    </div>
  );
}

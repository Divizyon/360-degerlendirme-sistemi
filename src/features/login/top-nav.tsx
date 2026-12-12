import Link from "next/link";
import { connection } from "next/server";

import { ProgramLevelNavLink } from "@/features/program-levels/program-level-nav-link";
import { getCurrentUser } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

import { getNavItemsForRole } from "./nav-items";
import { SignOutButton } from "./sign-out-button";

export async function TopNav() {
  // Per-request session read: stop build prerender here under cacheComponents.
  await connection();

  // Only decides what to show, so it uses getCurrentUser, which does not
  // write to audit_log. Pages and actions do the logged role check.
  let current;
  try {
    current = await getCurrentUser(await createClient());
  } catch (error) {
    console.error("[TopNav]", error);
    return null;
  }

  if (current.status === "no-role") {
    return (
      <div className="flex items-center gap-4">
        <SignOutButton />
      </div>
    );
  }
  if (current.status !== "ok") {
    return null;
  }

  const items = getNavItemsForRole(current.user.role);

  return (
    <div className="flex flex-wrap items-center justify-end gap-4">
      <nav aria-label="Ana menü" className="flex flex-wrap items-center gap-4">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-foreground"
          >
            {item.label}
          </Link>
        ))}
        <ProgramLevelNavLink />
      </nav>
      <SignOutButton />
    </div>
  );
}

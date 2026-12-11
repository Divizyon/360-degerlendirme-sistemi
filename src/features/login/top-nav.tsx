import Link from "next/link";
import { connection } from "next/server";

import { ProgramLevelNavLink } from "@/features/program-levels/program-level-nav-link";
import { requireRole } from "@/lib/auth/guard";
import { AUTH_MESSAGES, ROLES } from "@/lib/auth/roles";

import { getNavItemsForRole } from "./nav-items";
import { SignOutButton } from "./sign-out-button";

export async function TopNav() {
  // Per-request session read: stop build prerender here under cacheComponents.
  await connection();

  let auth;
  try {
    auth = await requireRole(ROLES, { audit: { resource: "top_nav" } });
  } catch (error) {
    console.error("[TopNav]", error);
    return null;
  }

  if (!auth.ok) {
    if (auth.message === AUTH_MESSAGES.noRole) {
      return (
        <div className="flex items-center gap-4">
          <SignOutButton />
        </div>
      );
    }
    return null;
  }

  const items = getNavItemsForRole(auth.user.role);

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

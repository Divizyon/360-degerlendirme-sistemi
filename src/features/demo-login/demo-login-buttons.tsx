"use client";

// TEMPORARY: demo sign-in for POs, to be removed before the showcase.

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";

import { StatusMessage } from "@/components/ui/status-message";
import { getHomePath } from "@/features/login/home-path";
import { ROLE_DISPLAY_LABELS } from "@/features/login/nav-items";
import { AUTH_MESSAGES, ROLES, type Role } from "@/lib/auth/roles";

import { demoLoginAction } from "./actions";

const ROLE_INITIALS: Record<Role, string> = {
  program_ekibi: "PE",
  direktor: "D",
  mentor: "M",
  katilimci: "K",
};

/** The demo roles as a list; picking one signs in with that role's demo account. */
export function DemoLoginButtons() {
  const router = useRouter();
  const [pendingRole, setPendingRole] = useState<Role | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function signInAs(role: Role) {
    setError(null);
    setPendingRole(role);
    try {
      const result = await demoLoginAction(role);
      if (result.ok) {
        router.replace(getHomePath({ status: "ok", role: result.data.role }));
        router.refresh();
        // Buttons stay locked while the role's home page loads.
        return;
      }
      setError(result.message);
    } catch {
      setError(AUTH_MESSAGES.signInFailed);
    }
    setPendingRole(null);
  }

  return (
    <div className="flex flex-col">
      {error && (
        <StatusMessage variant="error" appearance="box" className="mx-3 mb-2">
          {error}
        </StatusMessage>
      )}
      {ROLES.map((role) => (
        <button
          key={role}
          type="button"
          aria-busy={pendingRole === role || undefined}
          disabled={pendingRole !== null}
          onClick={() => signInAs(role)}
          className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-[var(--radius-button)] px-3 py-1.5 text-left font-semibold transition-colors hover:bg-[var(--bg-muted)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-default)] disabled:cursor-not-allowed disabled:opacity-45 aria-busy:bg-[var(--bg-muted)] aria-busy:opacity-100"
        >
          <span
            aria-hidden="true"
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-[13px] text-[var(--avatar-text)]"
            style={{ background: `var(--avatar-${role})` }}
          >
            {ROLE_INITIALS[role]}
          </span>
          <span className="flex-1">
            {pendingRole === role ? "Giriş yapılıyor…" : ROLE_DISPLAY_LABELS[role]}
          </span>
          <ChevronRight className="size-[18px] text-[var(--text-secondary)]" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

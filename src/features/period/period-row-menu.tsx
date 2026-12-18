"use client";

import Link from "next/link";
import { Popover } from "@base-ui/react/popover";
import { MoreHorizontal } from "lucide-react";

export type PeriodRowMenuLink = {
  href: string;
  label: string;
  /** Says which period the link is for (every row has the same visible texts). */
  ariaLabel: string;
};

/**
 * The "⋯" menu of a period row (prototype Dönemler): the less frequent links
 * (Puanlama, Ağırlıklar, Seviyeler, Kapsam, Düzenle). Only links, so the
 * dialogs of the row stay as their own buttons.
 */
export function PeriodRowMenu({
  links,
  triggerLabel,
}: {
  links: readonly PeriodRowMenuLink[];
  triggerLabel: string;
}) {
  if (links.length === 0) return null;

  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={triggerLabel}
        className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-button)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--accent-subtle)] hover:text-[var(--accent-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)] data-[popup-open]:bg-[var(--accent-subtle)]"
      >
        <MoreHorizontal className="size-5" aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={6} className="z-50">
          <Popover.Popup className="min-w-48 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-primary)] shadow-lg outline-none">
            <nav aria-label={triggerLabel} className="flex flex-col">
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-label={link.ariaLabel}
                  className="flex min-h-10 items-center rounded-[var(--radius-button)] px-3 text-sm font-medium transition-colors hover:bg-[var(--accent-subtle)] hover:text-[var(--accent-text)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-default)]"
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

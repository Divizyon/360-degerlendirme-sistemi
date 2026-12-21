"use client";

import { useState } from "react";
import Link from "next/link";
import { Popover } from "@base-ui/react/popover";
import { MoreHorizontal, Trash2 } from "lucide-react";

import { DeletePeriodButton } from "./delete-period-button";

export type PeriodRowMenuLink = {
  href: string;
  label: string;
  /** Says which period the link is for (every row has the same visible texts). */
  ariaLabel: string;
};

export type PeriodRowMenuDelete = {
  periodId: string;
  periodName: string;
  periodNameAccusative: string;
};

/**
 * The "⋯" menu of a period row (prototype Dönemler): the less frequent links
 * (Puanlama, Ağırlıklar, Seviyeler, Kapsam, Düzenle) and, for drafts, "Sil".
 * "Sil" closes the menu and opens the same confirmation dialog as before; the
 * dialog lives outside the popup so it stays open after the menu closes.
 */
export function PeriodRowMenu({
  links,
  triggerLabel,
  deletePeriod,
}: {
  links: readonly PeriodRowMenuLink[];
  triggerLabel: string;
  /** Shown only when the period can be deleted (draft); the server checks again. */
  deletePeriod?: PeriodRowMenuDelete | null;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (links.length === 0 && !deletePeriod) return null;

  return (
    <>
      <Popover.Root open={menuOpen} onOpenChange={setMenuOpen}>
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
              {deletePeriod ? (
                <>
                  {links.length > 0 ? <hr className="my-1 border-[var(--border-default)]" /> : null}
                  <button
                    type="button"
                    aria-label={`${deletePeriod.periodNameAccusative} sil`}
                    onClick={() => {
                      setMenuOpen(false);
                      setDeleteOpen(true);
                    }}
                    className="flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-[var(--radius-button)] px-3 text-left text-sm font-medium text-[var(--status-error-fg)] transition-colors hover:bg-[var(--status-error-fg)]/10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-default)]"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    Sil
                  </button>
                </>
              ) : null}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      {deletePeriod ? (
        <DeletePeriodButton
          periodId={deletePeriod.periodId}
          periodName={deletePeriod.periodName}
          periodNameAccusative={deletePeriod.periodNameAccusative}
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
        />
      ) : null}
    </>
  );
}

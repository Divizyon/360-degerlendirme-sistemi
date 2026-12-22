"use client";

import { useState } from "react";
import Link from "next/link";
import { Popover } from "@base-ui/react/popover";
import { MoreHorizontal, Square, Trash2 } from "lucide-react";

import { ClosePeriodButton } from "./close-period-button";
import { DeletePeriodButton } from "./delete-period-button";

export type PeriodRowMenuLink = {
  href: string;
  label: string;
  /** Says which period the link is for (every row has the same visible texts). */
  ariaLabel: string;
};

export type PeriodRowMenuClose = {
  periodId: string;
  periodNameAccusative: string;
  source: string;
};

export type PeriodRowMenuDelete = {
  periodId: string;
  periodName: string;
  periodNameAccusative: string;
};

/**
 * The close dialog's props: the period to close, or after a close (the row is no longer
 * closable) the one it was opened for, so the result message (steps that did not finish)
 * stays in the row. Null: nothing to render.
 */
export function closeDialogProps(
  current: PeriodRowMenuClose | null | undefined,
  opened: PeriodRowMenuClose | null,
): (PeriodRowMenuClose & { isClosable: boolean }) | null {
  const target = current ?? opened;
  return target ? { ...target, isClosable: Boolean(current) } : null;
}

/**
 * The "⋯" menu of a period row: the less frequent links (Puanlama, Ağırlıklar,
 * Seviyeler, Kapsam, Düzenle), then separated by a divider "Dönemi kapat" (for
 * closable active periods) and "Sil" (for drafts). Both dialogs live outside
 * the popup so they stay open after the menu closes.
 */
export function PeriodRowMenu({
  links,
  triggerLabel,
  closePeriod,
  deletePeriod,
}: {
  links: readonly PeriodRowMenuLink[];
  triggerLabel: string;
  /** Shown only when the period can be closed (active + periods:update); the server checks again. */
  closePeriod?: PeriodRowMenuClose | null;
  /** Shown only when the period can be deleted (draft); the server checks again. */
  deletePeriod?: PeriodRowMenuDelete | null;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [openedClose, setOpenedClose] = useState<PeriodRowMenuClose | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const closeDialog = closeDialogProps(closePeriod, openedClose);
  if (links.length === 0 && !closeDialog && !deletePeriod) return null;

  const hasActions = Boolean(closePeriod || deletePeriod);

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
              {hasActions && links.length > 0 ? (
                <hr className="my-1 border-[var(--border-default)]" />
              ) : null}
              {closePeriod ? (
                <button
                  type="button"
                  aria-label={`${closePeriod.periodNameAccusative} kapat`}
                  onClick={() => {
                    setMenuOpen(false);
                    setOpenedClose(closePeriod);
                    setCloseOpen(true);
                  }}
                  className="flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-[var(--radius-button)] px-3 text-left text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--accent-subtle)] hover:text-[var(--accent-text)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-default)]"
                >
                  <Square className="size-4" aria-hidden="true" />
                  Dönemi kapat
                </button>
              ) : null}
              {deletePeriod ? (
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
              ) : null}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      {closeDialog ? (
        <ClosePeriodButton
          periodId={closeDialog.periodId}
          periodNameAccusative={closeDialog.periodNameAccusative}
          isClosable={closeDialog.isClosable}
          source={closeDialog.source}
          open={closeOpen}
          onOpenChange={setCloseOpen}
        />
      ) : null}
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

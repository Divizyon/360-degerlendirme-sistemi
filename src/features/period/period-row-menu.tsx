"use client";

import { useReducer, type ReactNode } from "react";
import Link from "next/link";
import { Popover } from "@base-ui/react/popover";
import { Lock, MoreHorizontal, Trash2 } from "lucide-react";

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
  isClosable: boolean;
  source: string;
};

export type PeriodRowMenuDelete = {
  periodId: string;
  periodName: string;
  periodNameAccusative: string;
};

export type RowMenuState = {
  menuOpen: boolean;
  closeOpen: boolean;
  deleteOpen: boolean;
};

export const INITIAL_ROW_MENU_STATE: RowMenuState = {
  menuOpen: false,
  closeOpen: false,
  deleteOpen: false,
};

export type RowMenuEvent =
  | { type: "setMenuOpen"; open: boolean }
  | { type: "selectClose" }
  | { type: "setCloseOpen"; open: boolean }
  | { type: "selectDelete" }
  | { type: "setDeleteOpen"; open: boolean };

/**
 * Pure state transitions for the row menu and its confirmation dialogs.
 * Closing the menu never touches closeOpen or deleteOpen, so an opened dialog
 * stays open after the popup closes.
 */
export function nextRowMenuState(state: RowMenuState, event: RowMenuEvent): RowMenuState {
  switch (event.type) {
    case "setMenuOpen":
      return { ...state, menuOpen: event.open };
    case "selectClose":
      return { ...state, menuOpen: false, closeOpen: true };
    case "setCloseOpen":
      return { ...state, closeOpen: event.open };
    case "selectDelete":
      return { ...state, menuOpen: false, deleteOpen: true };
    case "setDeleteOpen":
      return { ...state, deleteOpen: event.open };
  }
}

export function PeriodRowMenuContent({
  links,
  triggerLabel,
  closePeriod,
  deletePeriod,
  onSelectClose,
  onSelectDelete,
}: {
  links: readonly PeriodRowMenuLink[];
  triggerLabel: string;
  closePeriod?: PeriodRowMenuClose | null;
  deletePeriod?: PeriodRowMenuDelete | null;
  onSelectClose?: () => void;
  onSelectDelete?: () => void;
}) {
  const canShowClose = Boolean(closePeriod?.isClosable);
  const hasActions = canShowClose || Boolean(deletePeriod);

  return (
    <>
      {links.length > 0 ? (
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
      ) : null}
      {links.length > 0 && hasActions ? <hr className="my-1 border-[var(--border-default)]" /> : null}
      {canShowClose && closePeriod ? (
        <button
          type="button"
          aria-label={`${closePeriod.periodNameAccusative} kapat`}
          onClick={onSelectClose}
          className="flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-[var(--radius-button)] px-3 text-left text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--accent-subtle)] hover:text-[var(--accent-text)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-default)]"
        >
          <Lock className="size-4 shrink-0" aria-hidden="true" />
          Dönemi kapat
        </button>
      ) : null}
      {deletePeriod ? (
        <button
          type="button"
          aria-label={`${deletePeriod.periodNameAccusative} sil`}
          onClick={onSelectDelete}
          className="flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-[var(--radius-button)] px-3 text-left text-sm font-medium text-[var(--status-error-fg)] transition-colors hover:bg-[var(--status-error-fg)]/10 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent-default)]"
        >
          <Trash2 className="size-4 shrink-0" aria-hidden="true" />
          Sil
        </button>
      ) : null}
    </>
  );
}

/**
 * The "⋯" menu of a period row (prototype Dönemler): the less frequent links
 * (Puanlama ayarları, Kapsam, Düzenle), "Dönemi kapat" for closable periods,
 * and "Sil" for drafts.
 * Confirmation dialogs live outside the popup so they stay open after the menu
 * closes and so ClosePeriodButton keeps showing its outcome after refresh.
 */
export function PeriodRowMenu({
  links,
  triggerLabel,
  closePeriod,
  deletePeriod,
  children,
}: {
  links: readonly PeriodRowMenuLink[];
  triggerLabel: string;
  /** Passed whenever the user can close periods; ClosePeriodButton stays mounted for outcome messages. */
  closePeriod?: PeriodRowMenuClose | null;
  /** Shown only when the period can be deleted (draft); the server checks again. */
  deletePeriod?: PeriodRowMenuDelete | null;
  /** Visible row action buttons rendered on a single line next to the "⋯" trigger. */
  children?: ReactNode;
}) {
  const [state, dispatch] = useReducer(nextRowMenuState, INITIAL_ROW_MENU_STATE);
  const hasMenuItems = links.length > 0 || Boolean(closePeriod?.isClosable) || Boolean(deletePeriod);

  const menuTrigger = hasMenuItems ? (
    <Popover.Root
      open={state.menuOpen}
      onOpenChange={(open) => dispatch({ type: "setMenuOpen", open })}
    >
      <Popover.Trigger
        aria-label={triggerLabel}
        className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-button)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--accent-subtle)] hover:text-[var(--accent-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)] data-[popup-open]:bg-[var(--accent-subtle)]"
      >
        <MoreHorizontal className="size-5" aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={6} className="z-50">
          <Popover.Popup className="min-w-48 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-primary)] shadow-lg outline-none">
            <PeriodRowMenuContent
              links={links}
              triggerLabel={triggerLabel}
              closePeriod={closePeriod}
              deletePeriod={deletePeriod}
              onSelectClose={() => dispatch({ type: "selectClose" })}
              onSelectDelete={() => dispatch({ type: "selectDelete" })}
            />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  ) : null;

  const dialogs = (
    <>
      {closePeriod ? (
        <ClosePeriodButton
          periodId={closePeriod.periodId}
          periodNameAccusative={closePeriod.periodNameAccusative}
          isClosable={closePeriod.isClosable}
          source={closePeriod.source}
          open={state.closeOpen}
          onOpenChange={(open) => dispatch({ type: "setCloseOpen", open })}
        />
      ) : null}
      {deletePeriod ? (
        <DeletePeriodButton
          periodId={deletePeriod.periodId}
          periodName={deletePeriod.periodName}
          periodNameAccusative={deletePeriod.periodNameAccusative}
          open={state.deleteOpen}
          onOpenChange={(open) => dispatch({ type: "setDeleteOpen", open })}
        />
      ) : null}
    </>
  );

  if (children !== undefined) {
    return (
      <div className="flex flex-col items-end gap-2">
        <div className="flex flex-nowrap items-center justify-end gap-2">
          {children}
          {menuTrigger}
        </div>
        {dialogs}
      </div>
    );
  }

  if (!hasMenuItems && !closePeriod) return null;

  return (
    <>
      {menuTrigger}
      {dialogs}
    </>
  );
}

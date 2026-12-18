import { cn } from "cn";

// Prototype `.seg`: sunken cream rail, the selected button raised on a light tile.
// Class helpers (not a component) so each screen keeps its own buttons, roles and handlers.

/** Rail around the buttons (put `role="group"` and an aria-label on it). */
export const SEGMENTED_RAIL_CLASS =
  "inline-flex gap-0.5 rounded-[var(--radius-card)] bg-[var(--bg-muted)] p-1 shadow-[inset_0_1px_3px_rgb(80_50_10/0.1)]";

/** One button in the rail. */
export function segmentedButtonClass(selected: boolean, className?: string): string {
  return cn(
    "inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-button)] px-3.5 py-[7px] text-left text-[13px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
    selected
      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[0_1px_2px_rgb(80_50_10/0.12),0_4px_10px_-4px_rgb(120_80_20/0.22)]"
      : "text-[var(--text-secondary)] hover:bg-[color-mix(in_srgb,var(--accent-default)_18%,transparent)] hover:text-[var(--text-primary)]",
    className,
  );
}

/** Prototype `.pill`: bordered light filter pill; the selected one is dark. */
export function pillClass(selected: boolean, className?: string): string {
  return cn(
    "inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-button)] border px-3.5 py-[7px] text-[13px] font-medium whitespace-nowrap shadow-[var(--shadow-rest)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
    selected
      ? "border-[var(--bg-inverse)] bg-[var(--bg-inverse)] text-[var(--text-on-inverse)]"
      : "border-[var(--border-card)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--accent-subtle)] hover:text-[var(--text-primary)]",
    className,
  );
}

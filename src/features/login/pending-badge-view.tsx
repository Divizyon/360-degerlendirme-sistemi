"use client";

import { Suspense, use } from "react";

type PendingBadgeVariant = "sidebar" | "rail" | "mobile" | "tooltip-suffix";

type PendingCountBadgeProps = {
  countPromise: Promise<number>;
  variant: PendingBadgeVariant;
};

function PendingCountBadgeInner({ countPromise, variant }: PendingCountBadgeProps) {
  const count = use(countPromise);
  if (count <= 0) return null;

  if (variant === "tooltip-suffix") {
    return <> ({count})</>;
  }

  if (variant === "rail") {
    return (
      <>
        <span
          aria-hidden="true"
          className="absolute top-1 right-1 rounded-[var(--radius-button)] bg-[var(--bg-muted)] px-1 py-0.5 text-[10px] leading-none font-semibold text-[var(--text-primary)] tabular-nums"
        >
          {count}
        </span>
        <span className="sr-only"> ({count} bekleyen)</span>
      </>
    );
  }

  if (variant === "mobile") {
    return (
      <span className="absolute -top-1.5 -right-3 rounded-[var(--radius-button)] bg-[var(--bg-muted)] px-1 py-0.5 text-[10px] leading-none font-semibold text-[var(--text-primary)] tabular-nums">
        {count}
      </span>
    );
  }

  return (
    <span className="rounded-[var(--radius-button)] bg-[var(--bg-muted)] px-1.5 py-0.5 text-xs leading-none font-semibold text-[var(--text-primary)] tabular-nums">
      {count}
    </span>
  );
}

/** Streams the pending-evaluation badge inside its own Suspense boundary without blocking navigation or page content. */
export function PendingCountBadge({ countPromise, variant }: PendingCountBadgeProps) {
  return (
    <Suspense fallback={null}>
      <PendingCountBadgeInner countPromise={countPromise} variant={variant} />
    </Suspense>
  );
}

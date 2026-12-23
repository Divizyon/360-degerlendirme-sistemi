"use client";

// TEMPORARY: demo sign-in for POs, to be removed before the showcase.
// Corner button next to the theme toggle; the roles open above it.
import { Popover } from "@base-ui/react/popover";
import { Users } from "lucide-react";

import { DemoLoginButtons } from "./demo-login-buttons";

export function DemoLoginMenu() {
  return (
    <Popover.Root>
      {/* Left of the theme toggle: 24px margin + 46px toggle + 8px gap. */}
      <Popover.Trigger className="fixed right-[78px] bottom-6 z-40 inline-flex h-[46px] cursor-pointer items-center gap-2 rounded-[var(--radius-button)] border border-[var(--border-card)] bg-[var(--bg-surface)] px-3.5 text-base font-semibold text-[var(--text-primary)] shadow-[var(--shadow-rest)] transition-colors hover:bg-[var(--bg-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)] data-[popup-open]:bg-[var(--accent-default)] data-[popup-open]:text-[var(--text-on-accent)]">
        <Users className="size-[18px]" aria-hidden="true" />
        Demo
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side="top"
          align="end"
          sideOffset={12}
          alignOffset={-54}
          collisionPadding={16}
          className="z-50 outline-none"
        >
          <Popover.Popup className="w-72 max-w-[calc(100vw-2rem)] rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] px-2 pt-4 pb-2 text-[var(--text-primary)] shadow-[var(--shadow-pop)] outline-none">
            <Popover.Title className="px-3 text-h3">Demo giriş</Popover.Title>
            <Popover.Description className="mt-0.5 mb-2 px-3 text-sm text-[var(--text-secondary)]">
              Denemek için bir rol seçin.
            </Popover.Description>
            <DemoLoginButtons />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

"use client";

// Small (i) next to a page title: what the page shows and what it leaves out, instead of a text block.
// Efe (23 Ara): also works without a mouse. It opens on hover, on tap or click, and when the keyboard
// reaches it; Esc, a tap elsewhere or moving on closes it. Without the script the text is the label.
import { Popover } from "@base-ui/react/popover";
import { Info } from "lucide-react";
import { useState } from "react";

export function InfoTip({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        openOnHover
        delay={150}
        aria-label={text}
        onFocus={(event) => {
          // Keyboard only: a tap also focuses the button, and its click opens the text itself.
          if (event.currentTarget.matches(":focus-visible")) setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        className="relative ml-2 inline-flex cursor-pointer rounded-full align-middle text-[var(--text-secondary)] outline-none after:absolute after:-inset-3.5 hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
      >
        <Info aria-hidden="true" className="size-4" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={8} collisionPadding={16} className="z-50 outline-none">
          {/* The focus stays on the button: the popup is only text, already read out as the button's label. */}
          <Popover.Popup
            initialFocus={false}
            finalFocus={false}
            data-info-tip=""
            className="max-w-[min(20rem,calc(100vw-2rem))] rounded-[var(--radius-card)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm leading-normal font-normal text-[var(--text-primary)] shadow-xl outline-none"
          >
            {text}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

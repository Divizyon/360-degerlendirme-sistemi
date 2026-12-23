"use client";

// Efe (23 Ara): long question texts must not break list layouts. The text wraps (also inside a very
// long word), is cut after a few lines and opens in place with "Devamını göster". The button is there
// only when the text is really cut. Forms and answer screens show the whole text instead.
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";

const CLAMP = { 2: "line-clamp-2", 3: "line-clamp-3" } as const;

export function LongText({
  text,
  lines = 3,
  htmlFor,
  className,
}: {
  text: string;
  lines?: keyof typeof CLAMP;
  /** Makes the text the label of this field, e.g. the checkbox of a picker row; the button stays outside it. */
  htmlFor?: string;
  className?: string;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);

  useEffect(() => {
    const element = ref.current;
    // An open text is never cut, so the last measured value is kept for "Daha az göster".
    if (!element || open) return;
    const observer = new ResizeObserver(() => setCut(element.scrollHeight > element.clientHeight + 1));
    observer.observe(element);
    return () => observer.disconnect();
  }, [open, text]);

  const textProps = {
    title: cut && !open ? text : undefined,
    className: cn("max-w-full whitespace-pre-line wrap-anywhere", open ? "block" : CLAMP[lines], className),
    children: text,
  };
  return (
    <span data-slot="long-text" className="flex min-w-0 flex-col items-start gap-1">
      {htmlFor ? (
        <label ref={(node) => void (ref.current = node)} htmlFor={htmlFor} {...textProps} />
      ) : (
        <span ref={(node) => void (ref.current = node)} {...textProps} />
      )}
      {cut && (
        <button
          type="button"
          aria-expanded={open}
          onClick={(event) => {
            // Rows that open something on click must not react to this button.
            event.stopPropagation();
            setOpen((current) => !current);
          }}
          className="relative rounded-[var(--radius-button)] text-xs font-semibold text-[var(--accent-text)] underline-offset-4 outline-none after:absolute after:-inset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
        >
          {open ? "Daha az göster" : "Devamını göster"}
        </button>
      )}
    </span>
  );
}

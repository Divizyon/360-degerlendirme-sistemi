import * as React from "react";
import { cn } from "cn";

import { OTP_LENGTH } from "./schemas";

/** Codes pasted from email often carry spaces ("1234 5678"); only the digits fit the boxes. */
export function toCodeDigits(value: string): string {
  return value.replace(/\D/g, "").slice(0, OTP_LENGTH);
}

/** The boxes hide the caret, so it always stays at the end; a selection is left alone. */
function keepCaretAtEnd(event: React.SyntheticEvent<HTMLInputElement>) {
  const input = event.currentTarget;
  const end = input.value.length;
  if (input.selectionStart === input.selectionEnd && input.selectionStart !== end) {
    input.setSelectionRange(end, end);
  }
}

type CodeInputProps = Omit<React.ComponentProps<"input">, "value" | "type"> & {
  /** What the boxes show; the field itself is uncontrolled (react-hook-form). */
  code: string;
};

/**
 * Sign-in code field drawn as one box per digit. It is a single real input behind the
 * boxes, so the label, paste, one-time-code autofill and screen readers work as usual.
 */
export function CodeInput({ code, className, ...props }: CodeInputProps) {
  const activeIndex = Math.min(code.length, OTP_LENGTH - 1);

  return (
    <div className={cn("group/code relative", className)}>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        onSelect={keepCaretAtEnd}
        className="absolute inset-0 size-full cursor-text border-0 bg-transparent text-base text-transparent caret-transparent outline-none selection:bg-transparent"
        {...props}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none relative grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${OTP_LENGTH}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: OTP_LENGTH }, (_, index) => (
          <span
            key={index}
            data-code-box=""
            className={cn(
              "flex h-13 items-center justify-center rounded-[var(--radius-field)] border border-[var(--border-card)] bg-[var(--bg-card)] font-heading text-xl font-semibold text-[var(--text-primary)] tabular-nums",
              "group-has-[[aria-invalid=true]]/code:ring-2 group-has-[[aria-invalid=true]]/code:ring-[var(--status-error-fg)] group-has-[[aria-invalid=true]]/code:ring-inset",
              "group-has-[input:read-only]/code:bg-[var(--bg-muted)]",
              index === activeIndex &&
                "group-focus-within/code:ring-2 group-focus-within/code:ring-[var(--accent-default)] group-focus-within/code:ring-inset",
            )}
          >
            {code[index] ?? ""}
          </span>
        ))}
      </div>
    </div>
  );
}

import * as React from "react";
import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "cn";

type InputProps = React.ComponentProps<"input"> & {
  /** Kept for compatibility; filled inputs always use `--bg-card` so they contrast with both page (`--bg-page`) and card (`--bg-surface`). */
  surface?: "page" | "card";
};

function Input({ className, type, surface: _surface, ...props }: InputProps) {
  void _surface;
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-[var(--button-height)] w-full min-w-0 rounded-[var(--radius-field)] border-0 bg-[var(--bg-card)] px-3.5 py-2 text-base text-[var(--text-primary)] transition-colors outline-none",
        "placeholder:text-[var(--text-secondary)]",
        "file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-semibold file:text-[var(--text-primary)]",
        "focus-visible:ring-2 focus-visible:ring-[var(--accent-default)]",
        "aria-invalid:ring-2 aria-invalid:ring-[var(--status-error-fg)]",
        "disabled:cursor-not-allowed disabled:opacity-45",
        "read-only:bg-[var(--bg-muted)] read-only:focus-visible:ring-0",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
export type { InputProps };

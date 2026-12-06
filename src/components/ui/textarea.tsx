import * as React from "react";
import { cn } from "cn";

type TextareaProps = React.ComponentProps<"textarea">;

function Textarea({ className, ...props }: TextareaProps) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "min-h-[112px] w-full min-w-0 rounded-[var(--radius-field)] border-0 bg-[var(--bg-card)] px-3.5 py-3 text-base leading-normal text-[var(--text-primary)] transition-colors outline-none",
        "placeholder:text-[var(--text-secondary)]",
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

export { Textarea };
export type { TextareaProps };

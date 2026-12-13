import * as React from "react";
import { cn } from "cn";

type ChipProps = React.ComponentProps<"button"> & {
  selected?: boolean;
};

function Chip({
  className,
  selected = false,
  type = "button",
  ...props
}: ChipProps) {
  return (
    <button
      type={type}
      data-slot="chip"
      aria-pressed={selected}
      className={cn(
        "inline-flex h-[34px] shrink-0 items-center justify-center gap-1.5 rounded-[var(--radius-button)] px-3 text-sm leading-[1.3] font-semibold whitespace-nowrap transition-colors duration-150 select-none cursor-pointer",
        "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)] focus-visible:shadow-[0_0_0_1px_var(--text-primary)]",
        "disabled:cursor-not-allowed disabled:opacity-45",
        selected
          ? "bg-[var(--bg-inverse)] text-[var(--text-on-inverse)] hover:bg-[color-mix(in_srgb,var(--bg-inverse),white_10%)]"
          : "bg-[var(--bg-muted)] text-[var(--text-primary)] hover:bg-[color-mix(in_srgb,var(--bg-muted),black_6%)]",
        className,
      )}
      {...props}
    />
  );
}

export { Chip };
export type { ChipProps };

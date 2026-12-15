import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const badgeVariants = cva(
  "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-[var(--radius-button)] px-2 text-xs leading-[1.3] font-semibold whitespace-nowrap select-none",
  {
    variants: {
      variant: {
        // 8% instead of 12%: keeps the text at 4.5:1 or more (design-rules §5, §8).
        success:
          "bg-[color-mix(in_srgb,var(--status-success-fg)_8%,var(--bg-page))] text-[var(--status-success-fg)]",
        warning:
          "bg-[color-mix(in_srgb,var(--status-warning-fg)_12%,var(--bg-page))] text-[var(--status-warning-fg)]",
        error:
          "bg-[color-mix(in_srgb,var(--status-error-fg)_12%,var(--bg-page))] text-[var(--status-error-fg)]",
        info:
          "bg-[color-mix(in_srgb,var(--status-info-fg)_12%,var(--bg-page))] text-[var(--status-info-fg)]",
        neutral: "bg-[var(--bg-muted)] text-[var(--text-primary)]",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

type BadgeProps = React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants>;

function Badge({ className, variant = "neutral", children, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    >
      <span className="size-2 shrink-0 rounded-full bg-current" aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}

export { Badge, badgeVariants };
export type { BadgeProps };

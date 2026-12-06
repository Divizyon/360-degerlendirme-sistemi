import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const buttonVariants = cva(
  [
    "group/button inline-flex shrink-0 items-center justify-center gap-2",
    "rounded-[var(--radius-button)] border border-transparent bg-clip-padding",
    "font-semibold whitespace-nowrap transition-colors duration-150 select-none cursor-pointer",
    "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]",
    "focus-visible:shadow-[0_0_0_1px_var(--text-primary)]",
    "disabled:cursor-not-allowed disabled:opacity-45 aria-disabled:cursor-not-allowed aria-disabled:opacity-45",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ].join(" "),
  {
    variants: {
      variant: {
        default:
          "bg-[var(--accent-default)] text-[var(--text-on-accent)] hover:bg-[color-mix(in_srgb,var(--accent-default),black_8%)] active:bg-[color-mix(in_srgb,var(--accent-default),black_12%)]",
        secondary:
          "bg-[var(--bg-inverse)] text-[var(--text-on-inverse)] hover:bg-[color-mix(in_srgb,var(--bg-inverse),white_10%)] active:bg-[color-mix(in_srgb,var(--bg-inverse),white_16%)]",
        ghost:
          "bg-[var(--bg-muted)] text-[var(--text-primary)] hover:bg-[color-mix(in_srgb,var(--bg-muted),black_6%)] active:bg-[color-mix(in_srgb,var(--bg-muted),black_12%)]",
        destructive:
          "bg-[var(--status-error-fg)] text-[var(--text-on-inverse)] hover:bg-[color-mix(in_srgb,var(--status-error-fg),black_8%)] active:bg-[color-mix(in_srgb,var(--status-error-fg),black_12%)]",
        outline:
          "border-[var(--border-card)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-muted)] active:bg-[color-mix(in_srgb,var(--bg-muted),black_6%)]",
        link: "text-[var(--accent-text)] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-[var(--button-height)] px-5 text-base",
        sm: "h-9 px-3.5 text-sm",
        lg: "h-[var(--button-height)] px-6 text-base",
        xs: "h-7 px-2.5 text-xs",
        icon: "size-[var(--button-height)]",
        "icon-sm": "size-9",
        "icon-xs": "size-7",
        "icon-lg": "size-[var(--button-height)]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

type ButtonProps = ButtonPrimitive.Props &
  VariantProps<typeof buttonVariants> & {
    loading?: boolean;
    loadingText?: string;
  };

function Button({
  className,
  variant = "default",
  size = "default",
  loading = false,
  loadingText = "Gönderiliyor…",
  disabled,
  children,
  ...props
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading);

  return (
    <ButtonPrimitive
      data-slot="button"
      disabled={isDisabled}
      aria-disabled={isDisabled || undefined}
      aria-busy={loading || undefined}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {loading ? (
        <span className="relative inline-flex items-center justify-center">
          <span className="invisible">{children}</span>
          <span className="absolute inset-0 flex items-center justify-center">
            {loadingText}
          </span>
        </span>
      ) : (
        children
      )}
    </ButtonPrimitive>
  );
}

export { Button, buttonVariants };
export type { ButtonProps };

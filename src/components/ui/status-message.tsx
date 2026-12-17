import * as React from "react";
import { cva } from "class-variance-authority";
import { CircleAlert, CircleCheck, CircleX, Info } from "lucide-react";
import { cn } from "cn";

// Sistem mesajı (design-rules §6 "Sistem mesajları", §8): durum yalnızca renkle değil,
// ikonla da verilir. Hata role="alert", diğerleri role="status" ile duyurulur.
type StatusMessageVariant = "success" | "info" | "warning" | "error";

const ICONS = {
  success: CircleCheck,
  info: Info,
  warning: CircleAlert,
  error: CircleX,
} satisfies Record<StatusMessageVariant, React.ComponentType<{ className?: string }>>;

const statusMessageVariants = cva("flex items-start gap-2 text-sm", {
  variants: {
    variant: {
      success: "text-[var(--status-success-fg)]",
      info: "text-[var(--status-info-fg)]",
      warning: "text-[var(--status-warning-fg)]",
      error: "text-[var(--status-error-fg)]",
    },
    // "box": durum zemini rengin sayfa rengiyle karışımından türetilir (§2 Durum).
    appearance: {
      inline: "",
      box: "rounded-[var(--radius-field)] border px-3.5 py-3",
    },
  },
  compoundVariants: [
    {
      variant: "success",
      appearance: "box",
      className:
        "border-[var(--status-success-fg)]/30 bg-[color-mix(in_srgb,var(--status-success-fg),var(--bg-page)_92%)]",
    },
    {
      variant: "info",
      appearance: "box",
      className:
        "border-[var(--status-info-fg)]/30 bg-[color-mix(in_srgb,var(--status-info-fg),var(--bg-page)_92%)]",
    },
    {
      variant: "warning",
      appearance: "box",
      className:
        "border-[var(--status-warning-fg)]/30 bg-[color-mix(in_srgb,var(--status-warning-fg),var(--bg-page)_92%)]",
    },
    {
      variant: "error",
      appearance: "box",
      className:
        "border-[var(--status-error-fg)]/30 bg-[color-mix(in_srgb,var(--status-error-fg),var(--bg-page)_92%)]",
    },
  ],
  defaultVariants: {
    appearance: "inline",
  },
});

type StatusMessageProps = Omit<React.HTMLAttributes<HTMLElement>, "role"> & {
  variant: StatusMessageVariant;
  appearance?: "inline" | "box";
  /** Mesajın içinde blok öğe (liste, birden çok paragraf) varsa "div". */
  as?: "p" | "div" | "span";
};

function StatusMessage({
  variant,
  appearance = "inline",
  as: Tag = "p",
  className,
  children,
  ...props
}: StatusMessageProps) {
  const Icon = ICONS[variant];
  const Content = Tag === "div" ? "div" : "span";
  return (
    <Tag
      data-slot="status-message"
      data-variant={variant}
      role={variant === "error" ? "alert" : "status"}
      className={cn(
        statusMessageVariants({ variant, appearance }),
        Tag === "span" && "inline-flex",
        className,
      )}
      {...props}
    >
      <Icon className="mt-[0.2em] size-4 shrink-0" aria-hidden="true" />
      <Content className="min-w-0">{children}</Content>
    </Tag>
  );
}

export { StatusMessage };
export type { StatusMessageProps, StatusMessageVariant };

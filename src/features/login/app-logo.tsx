// TODO(T14): logo SVG

type AppLogoProps = {
  variant: "light" | "dark";
  compact?: boolean;
};

export function AppLogo({ variant, compact = false }: AppLogoProps) {
  const wordmarkColor =
    variant === "dark" ? "text-[var(--text-on-inverse)]" : "text-[var(--text-primary)]";
  const subtitleColor =
    variant === "dark" ? "text-[var(--text-on-inverse)]/70" : "text-[var(--text-secondary)]";

  const mark = (
    <span
      aria-hidden="true"
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-button)] bg-[var(--accent-default)] font-heading text-base font-semibold text-[var(--text-on-accent)]"
    >
      D
    </span>
  );

  if (compact) {
    return <span className="inline-flex items-center">{mark}</span>;
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2.5">
        {mark}
        <span className={`font-heading text-lg leading-none font-semibold ${wordmarkColor}`}>
          Divizyon
        </span>
      </div>
      <span className={`text-xs leading-[1.3] font-semibold ${subtitleColor}`}>
        360° Değerlendirme
      </span>
    </div>
  );
}

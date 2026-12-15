// TODO(T14): geçici PNG, Divizyon logosunun SVG sürümü gelince değiştirilecek

import Image from "next/image";

type AppLogoProps = {
  variant: "light" | "dark";
  compact?: boolean;
};

const LOGO_ASSETS = {
  light: {
    src: "/brand/divizyon-logo-dark.png",
    width: 213,
    height: 52,
  },
  dark: {
    src: "/brand/divizyon-logo-light.png",
    width: 210,
    height: 52,
  },
} as const;

export function AppLogo({ variant, compact = false }: AppLogoProps) {
  if (compact) {
    return (
      <span className="inline-flex items-center">
        <span
          aria-hidden="true"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-button)] bg-[var(--accent-default)] font-heading text-base font-semibold text-[var(--text-on-accent)]"
        >
          D
        </span>
      </span>
    );
  }

  const logo = LOGO_ASSETS[variant];
  const subtitleColor =
    variant === "dark" ? "text-[var(--text-on-inverse)]/70" : "text-[var(--text-secondary)]";

  return (
    <div className="flex flex-col items-start gap-1.5">
      <Image
        src={logo.src}
        alt="Divizyon"
        width={logo.width}
        height={logo.height}
        loading="eager"
        className="h-7 w-auto object-contain"
      />
      <span className={`text-xs leading-[1.3] font-semibold ${subtitleColor}`}>
        360° Değerlendirme
      </span>
    </div>
  );
}

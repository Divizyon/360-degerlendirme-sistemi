import Image from "next/image";

type AppLogoProps = {
  variant: "light" | "dark";
  compact?: boolean;
  compactSize?: "sm" | "md";
};

const LOGO_ASSETS = {
  light: {
    src: "/brand/divizyon-logo-dark.svg",
    width: 1000,
    height: 249,
  },
  dark: {
    src: "/brand/divizyon-logo-light.svg",
    width: 1000,
    height: 249,
  },
} as const;

const COMPACT_LOGO_ASSETS = {
  light: {
    src: "/brand/divizyon-mark-dark.svg",
    width: 819,
    height: 819,
  },
  dark: {
    src: "/brand/divizyon-mark-light.svg",
    width: 819,
    height: 819,
  },
} as const;

const COMPACT_SIZE_CLASSES = {
  sm: "size-8",
  md: "size-10",
} as const;

export function AppLogo({
  variant,
  compact = false,
  compactSize = "sm",
}: AppLogoProps) {
  if (compact) {
    const mark = COMPACT_LOGO_ASSETS[variant];
    return (
      <span className="inline-flex items-center">
        <Image
          src={mark.src}
          alt=""
          aria-hidden="true"
          width={mark.width}
          height={mark.height}
          unoptimized
          loading="eager"
          className={`${COMPACT_SIZE_CLASSES[compactSize]} shrink-0 object-contain`}
        />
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
        unoptimized
        loading="eager"
        className="h-7 w-auto object-contain"
      />
      <span className={`text-xs leading-[1.3] font-semibold ${subtitleColor}`}>
        360° Değerlendirme
      </span>
    </div>
  );
}

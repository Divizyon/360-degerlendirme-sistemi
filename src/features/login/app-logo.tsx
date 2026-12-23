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
    if (variant === "light") {
      const darkMark = COMPACT_LOGO_ASSETS.dark;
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
            className={`${COMPACT_SIZE_CLASSES[compactSize]} shrink-0 object-contain dark:hidden`}
          />
          <Image
            src={darkMark.src}
            alt=""
            aria-hidden="true"
            width={darkMark.width}
            height={darkMark.height}
            unoptimized
            loading="eager"
            className={`${COMPACT_SIZE_CLASSES[compactSize]} hidden shrink-0 object-contain dark:block`}
          />
        </span>
      );
    }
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
    variant === "dark" ? "text-[var(--sidebar-muted)]" : "text-[var(--text-secondary)]";

  return (
    <div className="flex flex-col items-start gap-1.5">
      {variant === "light" ? (
        <>
          <Image
            src={logo.src}
            alt="Divizyon"
            width={logo.width}
            height={logo.height}
            unoptimized
            loading="eager"
            className="h-7 w-auto object-contain dark:hidden"
          />
          <Image
            src={LOGO_ASSETS.dark.src}
            alt="Divizyon"
            width={LOGO_ASSETS.dark.width}
            height={LOGO_ASSETS.dark.height}
            unoptimized
            loading="eager"
            className="hidden h-7 w-auto object-contain dark:block"
          />
        </>
      ) : (
        <Image
          src={logo.src}
          alt="Divizyon"
          width={logo.width}
          height={logo.height}
          unoptimized
          loading="eager"
          className="h-7 w-auto object-contain"
        />
      )}
      <span className={`text-xs leading-[1.3] font-semibold ${subtitleColor}`}>
        360° Değerlendirme
      </span>
    </div>
  );
}

/**
 * The full "Divizyon" logo at the head of the open desktop menu, with the "360° Değerlendirme"
 * wordmark under it (Efe, 23 Ara). Since #236 the menu follows the theme (light menu in the light
 * theme), so the logo does too: dark letters on the light menu, light letters on the dark one.
 */
export function SidebarLogo() {
  return (
    <span data-sidebar-logo="" className="inline-flex shrink-0 self-start">
      <Image
        src={LOGO_ASSETS.light.src}
        alt="Divizyon"
        width={LOGO_ASSETS.light.width}
        height={LOGO_ASSETS.light.height}
        unoptimized
        loading="eager"
        className="h-[22px] w-auto dark:hidden"
      />
      <Image
        src={LOGO_ASSETS.dark.src}
        alt="Divizyon"
        width={LOGO_ASSETS.dark.width}
        height={LOGO_ASSETS.dark.height}
        unoptimized
        loading="eager"
        className="hidden h-[22px] w-auto dark:block"
      />
    </span>
  );
}

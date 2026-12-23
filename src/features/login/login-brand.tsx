import Image from "next/image";

const LOGO = { width: 1000, height: 249 } as const;

/**
 * Divizyon logo with "360° Değerlendirme" under it, above the sign-in card. The name is plain
 * text with the lava fill (`wordmark-lava`): the drawn accents of Wordmark360 are placed for the
 * small menu size and come loose from the letters at this size.
 */
export function LoginBrand() {
  return (
    <div data-login-brand="" className="flex flex-col items-center gap-3">
      <Image
        src="/brand/divizyon-logo-dark.svg"
        alt="Divizyon"
        width={LOGO.width}
        height={LOGO.height}
        unoptimized
        loading="eager"
        className="h-auto w-[180px] sm:w-[210px] dark:hidden"
      />
      <Image
        src="/brand/divizyon-logo-light.svg"
        alt="Divizyon"
        width={LOGO.width}
        height={LOGO.height}
        unoptimized
        loading="eager"
        className="hidden h-auto w-[180px] sm:w-[210px] dark:block"
      />
      <span className="wordmark-lava font-heading text-[28px] leading-[1.35] font-bold whitespace-nowrap sm:text-[34px]">
        360° Değerlendirme
      </span>
    </div>
  );
}

import Image from "next/image";

import { ThemeToggle } from "./theme-toggle";

const LOGO = { width: 1000, height: 249 } as const;

/**
 * Signed-out screen chrome (Efe rev17): no top bar. A large, blurred Divizyon logo
 * sits behind the login cards with the lava-lamp blobs of the 360° wordmark drifting
 * inside its letters (`login-lava`, globals.css), and the theme toggle is pinned to
 * the bottom-right corner (the Next.js dev indicator sits bottom-left).
 */
export function LoginBackdrop() {
  return (
    <>
      <div aria-hidden="true" data-login-backdrop="" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute top-1/2 left-1/2 aspect-[1000/249] w-[min(94vw,1500px)] -translate-x-1/2 -translate-y-1/2 opacity-55 blur-[10px] dark:opacity-45">
          {/* Light theme: dark letters; dark theme: light letters. Amber parts are part of the logo. */}
          <Image
            src="/brand/divizyon-logo-dark.svg"
            alt=""
            width={LOGO.width}
            height={LOGO.height}
            unoptimized
            loading="eager"
            className="absolute inset-0 size-full object-contain dark:hidden"
          />
          <Image
            src="/brand/divizyon-logo-light.svg"
            alt=""
            width={LOGO.width}
            height={LOGO.height}
            unoptimized
            loading="eager"
            className="absolute inset-0 hidden size-full object-contain dark:block"
          />
          <div data-login-lava="" className="login-lava absolute inset-0" />
        </div>
      </div>
      <div className="fixed right-6 bottom-6 z-40 rounded-[var(--radius-button)] border border-[var(--border-card)] bg-[var(--bg-surface)] shadow-[var(--shadow-rest)]">
        <ThemeToggle />
      </div>
    </>
  );
}

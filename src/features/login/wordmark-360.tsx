import { cn } from "cn";

type Wordmark360Props = {
  className?: string;
  /**
   * When "Değerlendirme" shows: from `lg` (default) or always. The side menu uses "always" and
   * fades it with the menu's width (closed rail: "360°" only).
   */
  subtitle?: "lg" | "always";
};

/**
 * Top-bar "360° Değerlendirme" brand wordmark built in code (no raster image).
 * Uses the heading font token with animated amber accents matching the Divizyon
 * brand language, and hides the second word below `lg` so narrow top bars stay
 * uncluttered.
 *
 * REV15: the letters are filled like a lava lamp: soft amber blobs keep drifting
 * inside the glyphs (`wordmark-lava`, background-clip: text, globals.css).
 */
export function Wordmark360({ className, subtitle = "lg" }: Wordmark360Props) {
  return (
    <span
      role="img"
      aria-label="360° Değerlendirme"
      data-wordmark="360"
      className={cn(
        "wordmark-lava inline-flex shrink-0 items-baseline font-heading text-[28px] leading-[1.35] pb-[0.08em] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] select-none lg:text-[32px]",
        className,
      )}
    >
      <span aria-hidden="true" className="inline-flex items-baseline">
        <span>36</span>
        <span className="relative inline-block">
          0
          <span
            data-wordmark-accent="zero"
            className="wordmark-zero-slice pointer-events-none absolute inset-0 text-[var(--accent-default)]"
          >
            0
          </span>
        </span>
        <svg
          viewBox="0 0 12 12"
          fill="none"
          data-wordmark-accent="degree"
          className="wordmark-accent-pulse ml-[0.04em] inline-block h-[0.42em] w-[0.42em] self-start text-[var(--accent-default)]"
          style={{ animationDelay: "0.4s", marginTop: "0.02em" }}
        >
          <circle cx="6" cy="6" r="4" stroke="currentColor" strokeWidth="2.4" />
        </svg>
      </span>

      <span
        aria-hidden="true"
        data-wordmark-subtitle=""
        className={cn("ml-[0.34em] items-baseline", subtitle === "always" ? "inline-flex" : "hidden lg:inline-flex")}
      >
        <span>De</span>
        <span className="relative inline-block">
          g
          <svg
            viewBox="0 0 16 9"
            fill="none"
            data-wordmark-accent="g-breve"
            className="wordmark-accent-pulse pointer-events-none absolute -top-[0.03em] left-1/2 h-[0.23em] w-[0.44em] -translate-x-1/2 text-[var(--accent-default)]"
            style={{ animationDelay: "1.2s" }}
          >
            <path
              d="M2.5 2.5C3.4 6.2 5.4 7.2 8 7.2C10.6 7.2 12.6 6.2 13.5 2.5"
              stroke="currentColor"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          </svg>
        </span>
        <span>erle</span>
        <span className="relative inline-block">
          n
          <span
            data-wordmark-accent="n"
            className="wordmark-n-feet wordmark-accent-pulse pointer-events-none absolute inset-0 text-[var(--accent-default)]"
            style={{ animationDelay: "2.0s" }}
          >
            n
          </span>
        </span>
        <span>d</span>
        <span className="relative inline-block">
          ı
          <span
            data-wordmark-accent="i-dot"
            className="wordmark-accent-pulse pointer-events-none absolute top-[0.01em] left-1/2 h-[0.19em] w-[0.19em] -translate-x-1/2 rounded-full bg-[var(--accent-default)]"
            style={{ animationDelay: "2.8s" }}
          />
        </span>
        <span>rme</span>
      </span>
    </span>
  );
}

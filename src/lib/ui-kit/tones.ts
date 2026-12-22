// Colour tones for icons and small badges, built only from globals.css tokens.
// The soft background is the tone colour mixed with transparency, so no new hex
// codes are added.

export type Tone = "accent" | "info" | "success" | "warning" | "error" | "neutral";

/** Tailwind classes for an icon tile: soft background + strong foreground. */
export const TONE_ICON_CLASSES: Record<Tone, string> = {
  accent:
    "bg-[color-mix(in_srgb,var(--accent-default)_22%,transparent)] text-[var(--accent-text)]",
  info: "bg-[color-mix(in_srgb,var(--status-info-fg)_12%,transparent)] text-[var(--status-info-fg)]",
  success:
    "bg-[color-mix(in_srgb,var(--status-success-fg)_12%,transparent)] text-[var(--status-success-fg)]",
  warning:
    "bg-[color-mix(in_srgb,var(--status-warning-fg)_12%,transparent)] text-[var(--status-warning-fg)]",
  error:
    "bg-[color-mix(in_srgb,var(--status-error-fg)_12%,transparent)] text-[var(--status-error-fg)]",
  neutral: "bg-[var(--bg-card)] text-[var(--text-secondary)]",
};

/** Solid colour of a tone, for SVG strokes and bars. */
export const TONE_COLORS: Record<Tone, string> = {
  accent: "var(--accent-default)",
  info: "var(--status-info-fg)",
  success: "var(--status-success-fg)",
  warning: "var(--status-warning-fg)",
  error: "var(--status-error-fg)",
  neutral: "var(--border-strong)",
};

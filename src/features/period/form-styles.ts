// Shared form styles for native <select> elements. Kept in a plain module (not in a
// "use client" file) so both Server and Client Components can import it.

// Same look as <Input> (filled form field, design rules section 5). There is no
// shadcn Select in the project yet, so a native <select> is used to avoid adding
// a new package.
export const selectClassName = [
  "h-[var(--button-height)] w-full min-w-0 rounded-[var(--radius-field)] border border-[var(--border-card)] bg-[var(--bg-card)] px-3.5 py-2 text-base text-[var(--text-primary)] transition-colors outline-none",
  "focus-visible:ring-2 focus-visible:ring-[var(--accent-default)]",
  "aria-invalid:ring-2 aria-invalid:ring-[var(--status-error-fg)]",
  "disabled:cursor-not-allowed disabled:opacity-45",
].join(" ");

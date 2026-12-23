import { Info } from "lucide-react";

/** Small (i) next to a page title: what the page shows and what it leaves out, instead of a text block. */
export function InfoTip({ text }: { text: string }) {
  return (
    <span role="img" title={text} aria-label={text} className="ml-2 inline-flex align-middle text-[var(--text-secondary)]">
      <Info aria-hidden="true" className="size-4" />
    </span>
  );
}

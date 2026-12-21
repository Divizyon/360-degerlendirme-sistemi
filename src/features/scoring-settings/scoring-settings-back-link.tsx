import Link from "next/link";

export function ScoringSettingsBackLink({ periodId }: { periodId: string }) {
  return (
    <div>
      <Link
        href={`/donemler/${periodId}/puanlama-ayarlari`}
        className="inline-flex w-fit items-center text-sm font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
      >
        ← Puanlama ayarları
      </Link>
    </div>
  );
}

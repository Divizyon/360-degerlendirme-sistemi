// Ekip detayındaki "Öneriler" kartı (088; direktör ve program ekibi aynı başlığı görür): numaralı maddeler; amber yuvarlak numara, kalın başlık, gri
// açıklama. Maddeler kurallardan (insights.ts) hazır gelir; madde yoksa kart çizilmez. Server Component.
import type { TeamDetailRecommendation } from "./model";

export function Recommendations({ items }: { items: readonly TeamDetailRecommendation[] }) {
  if (items.length === 0) return null;
  return (
    <section
      aria-labelledby="recommendations-title"
      data-slot="card"
      className="flex flex-col gap-5 rounded-[var(--radius-card)] border border-[var(--border-card)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] sm:p-6"
    >
      <div className="flex flex-col gap-1">
        <h2 id="recommendations-title" className="text-h3">
          Öneriler
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">Ekibin bu dönemdeki sonuçlarına göre</p>
      </div>
      <ol className="flex flex-col gap-4">
        {items.map((item, index) => (
          <li key={`${index}-${item.title}`} className="flex items-start gap-3.5">
            <span
              aria-hidden="true"
              data-recommendation-number
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-default)] text-sm font-bold text-[var(--text-on-accent)] tabular-nums"
            >
              {index + 1}
            </span>
            <div className="flex min-w-0 flex-col gap-0.5 pt-1">
              <p className="font-semibold text-[var(--text-primary)]">{item.title}</p>
              <p className="text-sm text-[var(--text-secondary)]">{item.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

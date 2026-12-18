// UI uyarlaması: ekip ortalaması fark çubukları ve üye × bölüm ısı haritası.
// Veri hazır gelir (TeamProgress); burada hesaplama yok, yalnızca gösterim.
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { formatGap, type TeamProgress } from "./inventory-progress";
import { EMPTY_CELL, GapValue } from "./progress-parts";

/** Farkın bu değeri çubuk/hücre rengini tam doyurur (1–5 ölçeğinde makul bir üst sınır). */
const FULL_GAP = 0.8;

/** Fark işaretine göre durum renginin yüzde karışımı; boş fark nötr kalır. */
export function gapTint(gap: number | null): string {
  if (gap === null || gap === 0) return "var(--bg-muted)";
  const share = Math.round(Math.min(Math.abs(gap) / FULL_GAP, 1) * 35) + 10;
  const tone = gap > 0 ? "var(--status-success-fg)" : "var(--status-error-fg)";
  return `color-mix(in srgb, ${tone} ${share}%, var(--bg-surface))`;
}

/** Bölüm bazında ekip ortalaması farkı (bitiş − başlangıç). */
export function SectionGapBars({ progress }: { progress: TeamProgress }) {
  if (progress.sections.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Ekip ortalaması farkı</CardTitle>
        <p className="text-sm text-[var(--text-secondary)]">
          Bitiş eksi başlangıç, form bölümü bazında. {progress.comparedMemberCount} üye karşılaştırıldı.
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {progress.sections.map((section) => {
          const gap = section.averageGap;
          const width = gap === null ? 0 : Math.min(Math.abs(gap) / FULL_GAP, 1) * 100;
          return (
            <div key={section.section} className="flex items-center gap-3">
              <span className="w-36 shrink-0 text-sm font-semibold sm:w-44">{section.section}</span>
              <div className="h-3 min-w-0 flex-1 bg-[var(--bg-muted)]" aria-hidden="true">
                <div
                  className="h-full"
                  style={{
                    width: `${width}%`,
                    background: gap !== null && gap < 0 ? "var(--status-error-fg)" : "var(--status-success-fg)",
                  }}
                />
              </div>
              <span className="w-20 shrink-0 text-right text-sm">
                <GapValue gap={gap} />
              </span>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

/** Üye × bölüm tablosu; hücre rengi farkın yönünü ve büyüklüğünü gösterir, değer yazı olarak da vardır. */
export function GapHeatmap({ progress }: { progress: TeamProgress }) {
  if (progress.members.length === 0 || progress.sections.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Üye × form bölümü</CardTitle>
        <p className="text-sm text-[var(--text-secondary)]">
          Hücre: bitiş eksi başlangıç farkı. Yeşil artış, kırmızı düşüş; bitiş envanteri olmayan hücre boş kalır.
        </p>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-separate border-spacing-1 text-sm">
          <thead>
            <tr>
              <th scope="col" className="p-2 text-left font-semibold">
                Üye
              </th>
              {progress.sections.map((section) => (
                <th key={section.section} scope="col" className="p-2 text-center font-semibold">
                  {section.section}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {progress.members.map((member) => (
              <tr key={member.participantId}>
                <th scope="row" className="p-2 text-left font-semibold whitespace-nowrap">
                  {member.name}
                </th>
                {member.sections.map((cell) => (
                  <td
                    key={cell.section}
                    className="p-2 text-center font-semibold tabular-nums"
                    style={{ background: gapTint(cell.gap) }}
                  >
                    {cell.gap === null ? (
                      <span className="text-[var(--text-secondary)]">{EMPTY_CELL}</span>
                    ) : (
                      formatGap(cell.gap)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

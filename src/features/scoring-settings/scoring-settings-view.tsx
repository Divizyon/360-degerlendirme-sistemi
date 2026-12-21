import Link from "next/link";
import { ArrowLeft, ChevronRight, Layers, Scale, SlidersHorizontal, type LucideIcon } from "lucide-react";
import { cn } from "cn";

import { PageHeader } from "@/components/ui-kit/page-header";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TONE_ICON_CLASSES, type Tone } from "@/lib/ui-kit/tones";

type ScoringSettingsCardItem = {
  key: "weights" | "question-scores" | "levels";
  title: string;
  description: string;
  href: string;
  icon: LucideIcon;
  tone: Tone;
};

type ScoringSettingsViewProps = {
  period: {
    id: string;
    title: string | null;
  };
};

export function ScoringSettingsView({ period }: ScoringSettingsViewProps) {
  const base = `/donemler/${period.id}`;
  const cards: ScoringSettingsCardItem[] = [
    {
      key: "weights",
      title: "Tür ağırlığı",
      description: "Genel puana girecek değerlendirme türlerini ve yüzde ağırlıklarını belirleyin.",
      href: `${base}/agirliklar`,
      icon: Scale,
      tone: "accent",
    },
    {
      key: "question-scores",
      title: "Soru ağırlıkları",
      description: "Soruların ağırlıklarını ve çoktan seçmeli seçenek puanlarını düzenleyin.",
      href: `${base}/puanlama`,
      icon: SlidersHorizontal,
      tone: "info",
    },
    {
      key: "levels",
      title: "Seviye tanımları",
      description: "Genel ve değerlendirme türü bazında puan seviye aralıklarını tanımlayın.",
      href: `${base}/seviyeler`,
      icon: Layers,
      tone: "success",
    },
  ];

  return (
    <>
      <div className="flex flex-col gap-2">
        <Link
          href="/donemler"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Dönemlere dön
        </Link>
        <PageHeader
          title={`${period.title ?? "Değerlendirme dönemi"} · Puanlama ayarları`}
          description="Bu dönemin tür ağırlıklarını, soru ağırlıklarını ve seviye tanımlarını yönetin."
        />
      </div>

      <ul aria-label="Puanlama ayarları bölümleri" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <li key={card.key} className="h-full">
              <Link
                href={card.href}
                className="group block h-full rounded-[var(--radius-card)] transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-default)]"
              >
                <Card className="h-full transition-[border-color,box-shadow] group-hover:border-[var(--accent-default)] group-hover:shadow-[var(--shadow-pop)]">
                  <CardHeader className="gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "grid size-11 shrink-0 place-items-center rounded-[var(--radius-card)] [&_svg]:size-5",
                          TONE_ICON_CLASSES[card.tone],
                        )}
                      >
                        <Icon />
                      </span>
                      <ChevronRight
                        aria-hidden="true"
                        className="size-5 shrink-0 text-[var(--text-secondary)] transition-colors group-hover:text-[var(--text-primary)]"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <CardTitle as="h2">{card.title}</CardTitle>
                      <CardDescription>{card.description}</CardDescription>
                    </div>
                  </CardHeader>
                </Card>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

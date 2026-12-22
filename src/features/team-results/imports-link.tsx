// Efe (22 Ara): "Aktarım" yan menüden kalktı. Program ekibi aktarım sayfalarına Sonuçlar başlığındaki
// butonla gider ve oradan "Sonuçlara dön" ile döner. Aktarım sayfaları ve yetkileri değişmedi.
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

export const IMPORTS_HREF = "/aktarim/akran";
export const RESULTS_HREF = "/sonuclar/ekipler";

/** Sonuçlar başlığındaki buton; "Program seviyesi belirleme" ile aynı görünüm (outline, sm). Rol kontrolü sayfada. */
export function ImportsLink() {
  return (
    <Link href={IMPORTS_HREF} className={buttonVariants({ variant: "outline", size: "sm" })}>
      Aktarım
    </Link>
  );
}

/** Aktarım sayfalarının üstündeki geri bağlantısı; seviye sayfalarındaki "Sonuçlara dön" ile aynı kalıp. */
export function ResultsBackLink() {
  return (
    <Link
      href={RESULTS_HREF}
      className="inline-flex w-fit min-h-11 items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      Sonuçlara dön
    </Link>
  );
}

// Efe (22 Ara): "Aktarım" yan menüden kalktı. Program ekibi aktarım sayfalarına Sonuçlar başlığındaki
// butonla gider ve oradan "Sonuçlara dön" ile döner. Aktarım sayfaları ve yetkileri değişmedi.
import Link from "next/link";
import { BackLink } from "@/components/ui-kit/back-link";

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
    <BackLink href={RESULTS_HREF}>Sonuçlara dön</BackLink>
  );
}

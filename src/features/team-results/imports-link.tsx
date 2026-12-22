// Efe (22 Ara): "Aktarım" yan menüden kalktı. Program ekibi aktarım sayfalarına Sonuçlar araç çubuğundaki
// "İşlemler" menüsünden gider ve oradan "Sonuçlara dön" ile döner. Aktarım sayfaları ve yetkileri değişmedi.
import { BackLink } from "@/components/ui-kit/back-link";

export const IMPORTS_HREF = "/aktarim/akran";
export const RESULTS_HREF = "/sonuclar/ekipler";

/** Aktarım sayfalarının üstündeki geri bağlantısı; seviye sayfalarındaki "Sonuçlara dön" ile aynı kalıp. */
export function ResultsBackLink() {
  return (
    <BackLink href={RESULTS_HREF}>Sonuçlara dön</BackLink>
  );
}

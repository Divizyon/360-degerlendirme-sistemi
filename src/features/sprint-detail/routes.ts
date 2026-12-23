// Ekip detayı (088) ve eski sprint detayı adreslerinin saf kuralları; sayfa dosyaları (src/app/sonuclar/ekipler/sprint)
// bunları kullanır. Veritabanına bağlanmaz.
//
// Ekip detayı: /sonuclar/ekipler/sprint/<sprintId>/ekip/<teamId>?iterasyon=<id> (bağlantı team-results teamDetailHref).
// Eski sprint detayı /sonuclar/ekipler/sprint/<sprintId> artık sonuçlar sayfasına, o sprint seçili olarak yönlenir. Örnek
// veri adresi ("ornek-…") ve sayısal olmayan anahtar sayfa bulunamadı (404) olur.
import {
  INVENTORY_ITERATION_PARAM,
  parsePositiveId,
  resultsModeHref,
} from "@/features/inventory-results/results-mode";

type QueryValue = string | string[] | undefined;

/** Ekip detayı adresinden sprint, ekip ve dönem; sprint ya da ekip pozitif tam sayı değilse null (404). */
export function parseTeamDetailTarget(
  key: string,
  teamId: string,
  query: Readonly<Record<string, QueryValue>>,
): { sprintId: number; teamId: number; iterationId: number | null } | null {
  const sprintId = parsePositiveId(key);
  const team = parsePositiveId(teamId);
  if (sprintId === null || team === null) return null;
  return { sprintId, teamId: team, iterationId: parsePositiveId(query[INVENTORY_ITERATION_PARAM]) };
}

/**
 * Eski sprint detayı adresinin yönlendirmesi: "/sonuclar/ekipler?iterasyon=12&sprint=41" (dönem yoksa yalnız
 * ?sprint=). Anahtar sayısal sprint kimliği değilse (ör. "ornek-360-degerlendirme") null: sayfa bulunamadı.
 */
export function legacySprintDetailRedirect(key: string, query: Readonly<Record<string, QueryValue>>): string | null {
  const sprintId = parsePositiveId(key);
  if (sprintId === null) return null;
  return resultsModeHref("sprint", { iterationId: parsePositiveId(query[INVENTORY_ITERATION_PARAM]), sprintId });
}

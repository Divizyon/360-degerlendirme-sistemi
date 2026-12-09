// Sorunlu satır formunda hangi sütunların gösterileceği (US 2.4.4, T2.4.4-1). Saf fonksiyon.
//
// Bir aktarımda onlarca soru sütunu olabilir; formda yalnız sorunlu sütunlar gösterilir.
// Sorun bir sütuna bağlı değilse (ya da bilinmeyen bir sütundaysa) bütün sütunlar gösterilir.
// Kişi sütunları (e-posta) listeden seçilir (AC1).
import type { FixColumn } from "@/components/import-fix-row-form";
import type { FixableRow } from "@/lib/import/fix-row";
import { normalizeHeader } from "@/lib/import/table";

export type FixFormSpec = {
  /** Aktarımın sütun başlıkları, şablondaki sırayla. */
  headers: string[];
  /** Değeri katılımcı listesinden seçilen sütunlar. */
  personHeaders: string[];
  /** Seçilebilecek kişiler: değer ve etiket e-postadır. */
  personOptions: { value: string; label: string }[];
};

export function rowFormColumns(row: Pick<FixableRow, "issues">, spec: FixFormSpec): FixColumn[] {
  const byNormalized = new Map(spec.headers.map((header) => [normalizeHeader(header), header]));
  const issueHeaders = new Set<string>();
  let showAll = row.issues.length === 0;

  for (const issue of row.issues) {
    const header = issue.column === null ? undefined : byNormalized.get(normalizeHeader(issue.column));
    if (header === undefined) showAll = true;
    else issueHeaders.add(header);
  }

  const persons = new Set(spec.personHeaders.map(normalizeHeader));
  return spec.headers
    .filter((header) => showAll || issueHeaders.has(header))
    .map((header) =>
      persons.has(normalizeHeader(header)) ? { header, options: spec.personOptions } : { header },
    );
}

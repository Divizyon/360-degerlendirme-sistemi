// Program ve kişi seviyesi belirleme sayfalarının adları, yolları ve URL yardımcıları (Efe, 22 Aralık 2026).
import type { LevelScope } from "./iteration-levels-load";

export const ITERATION_PARAM = "iterasyon";

export const LEVEL_PAGES = {
  program: { title: "Program seviyesi belirleme", href: "/program-seviyesi" },
  person: { title: "Kişi seviyesi belirleme", href: "/program-seviyesi/kisi" },
} as const satisfies Record<LevelScope, { title: string; href: string }>;

export const OTHER_SCOPE: Record<LevelScope, LevelScope> = { program: "person", person: "program" };

export function parseIterationParam(value: string | string[] | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const id = raw === undefined ? Number.NaN : Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Diğer listeye geçiş bağlantısı; seçili iterasyon korunur. */
export function levelPageHref(scope: LevelScope, iterationId: number | null): string {
  const base = LEVEL_PAGES[scope].href;
  return iterationId === null ? base : `${base}?${ITERATION_PARAM}=${iterationId}`;
}

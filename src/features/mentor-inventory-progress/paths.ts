// US 9.2.2: ekranların adresleri ve URL parametreleri.

export const INVENTORY_PROGRESS_PATH = "/envanter-gelisimi";

export const GROUP_PARAM = "grup";
export const VIEW_PARAM = "gorunum";
export const SECTION_VIEW = "bolum";
export const SECTION_PARAM = "bolum";
export const ANSWER_PARAM = "cevap";
export const CHANGED_ANSWERS = "degisen";

function withQuery(path: string, params: Record<string, string | null | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, value);
  }
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/** Ekip ekranı: üye bazında (varsayılan) ya da bölüm karşılaştırması. */
export function teamProgressHref(
  groupKey: string | null,
  options: { sectionView?: boolean; section?: string | null } = {},
): string {
  return withQuery(INVENTORY_PROGRESS_PATH, {
    [GROUP_PARAM]: groupKey,
    [VIEW_PARAM]: options.sectionView ? SECTION_VIEW : null,
    [SECTION_PARAM]: options.sectionView ? options.section : null,
  });
}

/** Kişi detayı. */
export function memberDetailHref(
  participantId: string,
  groupKey: string | null,
  options: { onlyChanged?: boolean } = {},
): string {
  return withQuery(`${INVENTORY_PROGRESS_PATH}/${encodeURIComponent(participantId)}`, {
    [GROUP_PARAM]: groupKey,
    [ANSWER_PARAM]: options.onlyChanged ? CHANGED_ANSWERS : null,
  });
}

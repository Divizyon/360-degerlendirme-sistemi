// Genel aramanın saf kuralları (plan §1.4): sorgu sınırı, gruplar ve sonuç bağlantıları.
// Rol süzmesi veritabanında (search_global) yapılır; burada yalnız bağlantı seçilir. Bağlantı sayfası
// kendi yetki kontrolünü yine yapar; rolün açabileceği bir sayfa yoksa sonuç bağlantısız gösterilir.
import type { Role } from "@/lib/auth/roles";

import type { SearchRow } from "./schemas";

export const SEARCH_PATH = "/arama";
export const SEARCH_QUERY_PARAM = "q";
export const MIN_QUERY_LENGTH = 2;
export const MAX_QUERY_LENGTH = 100;
/** Öneri listesinde grup başına sonuç (plan: ilk 5). */
export const SUGGESTION_LIMIT = 5;
/** Arama sayfasında grup başına sonuç (RPC üst sınırı 20). */
export const PAGE_LIMIT = 20;

export const SEARCH_MESSAGES = {
  tooShort: `Aramak için en az ${MIN_QUERY_LENGTH} karakter yaz.`,
  tooLong: `Arama en çok ${MAX_QUERY_LENGTH} karakter olabilir.`,
  failed: "Arama şu an yapılamadı. Biraz sonra yeniden dene.",
  empty: "Sonuç bulunamadı. Başka bir kelimeyle dene.",
} as const;

export type SearchKind = "user" | "team" | "question" | "period";

/** Gösterim sırası ve başlıklar. */
export const SEARCH_GROUPS: readonly { kind: SearchKind; label: string }[] = [
  { kind: "user", label: "Kişiler" },
  { kind: "team", label: "Ekipler" },
  { kind: "question", label: "Sorular" },
  { kind: "period", label: "Dönemler" },
];

export type SearchItem = {
  kind: SearchKind;
  id: string;
  title: string;
  subtitle: string;
  href: string | null;
};
export type SearchGroup = {
  kind: SearchKind;
  label: string;
  items: SearchItem[];
};

export type QueryCheck =
  | { status: "empty" }
  | { status: "tooShort"; query: string }
  | { status: "tooLong"; query: string }
  | { status: "ok"; query: string };

/** Adres ya da kutudan gelen sorguyu kırpar ve sınırı denetler (RPC ile aynı kural). */
export function checkQuery(raw: unknown): QueryCheck {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const query = typeof value === "string" ? value.trim() : "";
  if (query.length === 0) return { status: "empty" };
  if (query.length < MIN_QUERY_LENGTH) return { status: "tooShort", query };
  if (query.length > MAX_QUERY_LENGTH) return { status: "tooLong", query };
  return { status: "ok", query };
}

export function searchPageHref(query: string): string {
  return `${SEARCH_PATH}?${new URLSearchParams({ [SEARCH_QUERY_PARAM]: query.trim() })}`;
}

const enc = encodeURIComponent;

/** Sonucun açılacağı sayfa; rolün açabileceği uygun sayfa yoksa null. */
export function searchResultHref(
  kind: SearchKind,
  id: string,
  role: Role,
): string | null {
  switch (kind) {
    case "user":
      // Kişi sayfası yalnız mentorda var (üye envanter gelişimi).
      return role === "mentor" ? `/envanter-gelisimi/${enc(id)}` : null;
    case "team":
      if (role === "program_ekibi" || role === "direktor")
        return "/sonuclar/ekipler";
      return role === "mentor" ? "/ekip-sonuclarim" : null;
    case "question":
      return role === "program_ekibi"
        ? `/soru-havuzu/${enc(id)}/duzenle`
        : null;
    case "period":
      if (role === "program_ekibi") return `/donemler/${enc(id)}/duzenle`;
      if (role === "mentor") return `/ekip-sonuclarim?donem=${enc(id)}`;
      if (role === "katilimci") return `/sonuclarim/${enc(id)}`;
      return null;
  }
}

function isKind(kind: string): kind is SearchKind {
  return SEARCH_GROUPS.some((group) => group.kind === kind);
}

/** Satırları sabit grup sırasına koyar; boş gruplar çıkar, RPC'nin sırası korunur. */
export function groupSearchRows(
  rows: readonly SearchRow[],
  role: Role,
): SearchGroup[] {
  return SEARCH_GROUPS.map(({ kind, label }) => ({
    kind,
    label,
    items: rows
      .filter((row) => row.kind === kind && isKind(row.kind))
      .map((row) => ({
        kind,
        id: row.id,
        title: row.title,
        subtitle: row.subtitle,
        href: searchResultHref(kind, row.id, role),
      })),
  })).filter((group) => group.items.length > 0);
}

// Açık uçlu yorum türü (CU-z8r3fedk9n, UI 12/13; karar #83).
// Veritabanında deg360.comment_kind: 'strength' | 'improvement'; boş = belirtilmemiş.
// _v2 yorum RPC'leri türsüz yorumu 'unspecified' döndürür. Saf kod: veritabanına bağlanmaz.
import { z } from "zod";

export const COMMENT_KINDS = ["strength", "improvement", "unspecified"] as const;
export type CommentKind = (typeof COMMENT_KINDS)[number];

/** Soru formunda seçilebilen türler (veritabanına yazılan değerler); boş = belirtilmemiş. */
export const STORED_COMMENT_KINDS = ["strength", "improvement"] as const;
export type StoredCommentKind = (typeof STORED_COMMENT_KINDS)[number];

export const COMMENT_KIND_LABELS: Record<CommentKind, string> = {
  strength: "Güçlü yön",
  improvement: "Gelişim önerisi",
  unspecified: "Belirtilmemiş",
};

/** Sekme başlıkları (prototip: "Güçlü yönler · N" / "Gelişim önerileri · N"). */
export const COMMENT_KIND_TAB_LABELS = {
  all: "Tümü",
  strength: "Güçlü yönler",
  improvement: "Gelişim önerileri",
} as const;

export type CommentKindTab = keyof typeof COMMENT_KIND_TAB_LABELS;

/** Bilinmeyen ya da boş değer 'unspecified' sayılır (yeni bir tür eklenirse ekran kırılmaz). */
export const commentKindSchema = z.preprocess(
  (value) => (value === "strength" || value === "improvement" ? value : "unspecified"),
  z.enum(COMMENT_KINDS),
);

/** Sekmeye göre süzme: "Tümü" her yorumu (türsüzler dahil) gösterir. */
export function filterByCommentKind<T extends { kind: CommentKind }>(items: readonly T[], tab: CommentKindTab): T[] {
  return tab === "all" ? [...items] : items.filter((item) => item.kind === tab);
}

/** Sekme sayıları. */
export function countCommentKinds(items: readonly { kind: CommentKind }[]): Record<CommentKindTab, number> {
  return {
    all: items.length,
    strength: items.filter((item) => item.kind === "strength").length,
    improvement: items.filter((item) => item.kind === "improvement").length,
  };
}

// "Seni anlatan kelimeler": yorumlarda en sık geçen anlamlı kelimeler (saf).
// Küçük harfe çevrilir (tr), noktalama atılır, kısa ve bağlaç/zamir gibi sık kelimeler sayılmaz.

const STOP_WORDS = new Set([
  "ve", "ile", "bir", "bu", "da", "de", "çok", "daha", "için", "ama", "gibi", "olarak", "en", "ki", "mi", "mı",
  "her", "hep", "biraz", "şey", "olan", "oldu", "olur", "olması", "sonra", "önce", "kadar", "zaman", "bazen",
  "bence", "onun", "ona", "onu", "o", "ben", "biz", "siz", "sen", "bizim", "sizin", "senin", "benim", "veya",
  "ya", "yani", "ise", "değil", "var", "yok", "iyi", "güzel", "sürekli", "konusunda", "konuda", "tüm", "bütün",
]);

export type WordCount = { word: string; count: number };

export function topWords(comments: readonly string[], limit = 18): WordCount[] {
  const counts = new Map<string, number>();
  for (const comment of comments) {
    for (const raw of comment.toLocaleLowerCase("tr").split(/[^\p{L}]+/u)) {
      if (raw.length < 4 || STOP_WORDS.has(raw)) continue;
      counts.set(raw, (counts.get(raw) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, "tr"))
    .slice(0, limit);
}

// "Seni anlatan kelimeler": the words used most in the comments already shown on the page.
// Pure counting, no language model. Turkish suffixes are not removed, so forms count separately.

export type CommentWord = { word: string; count: number };

const MIN_LENGTH = 4;
const MIN_COUNT = 2;

/** Common words that say nothing about the person. */
const STOP_WORDS = new Set(
  (
    "acaba ama ancak artık aslında ayrıca bana bazen bazı belki ben benim beri bile birçok biraz biri birkaç birlikte bizim bunu bunun burada " +
    "çok çünkü daha dair değil diğer diye dolayı eğer elinden fakat fazla gayet genel genelde gibi göre hala hangi hatta hem henüz hepsi her herkes hiç " +
    "için içinde ile ilgili ise kadar karşı kendi kendine kendini kendisi kez konuda konusunda nasıl neden nedeniyle olan olarak olabilir olacak oldu " +
    "olduğu olduğunu olduğunda olması olmasına olsa olur oluyor onun önce orada oysa öyle özellikle rağmen sadece sana sence senin şekilde şey şeyi sonra şöyle " +
    "tüm tarafından üzerinde üzerine vardı veya yani yapıyor yapması yaptı yaptığı yerine yine yoktu yüzden zaman zamanda zaten ediyor etmesi ettiği bütün böyle bunlar iyi"
  ).split(" "),
);

export function commentWords(texts: readonly string[], limit = 14): CommentWord[] {
  const counts = new Map<string, number>();
  // The same text sent several times counts once.
  for (const text of new Set(texts)) {
    // Once per comment: one person repeating a word does not make it common.
    const words = new Set(text.toLocaleLowerCase("tr").match(/\p{L}+/gu) ?? []);
    for (const word of words) {
      if (word.length < MIN_LENGTH || STOP_WORDS.has(word)) continue;
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([word, count]) => ({ word, count }))
    .filter(({ count }) => count >= MIN_COUNT)
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, "tr"))
    .slice(0, limit);
}

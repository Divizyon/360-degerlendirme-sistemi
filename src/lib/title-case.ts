/** Joining words stay small inside a title. */
const SMALL_WORDS = new Set(["ve", "ile", "veya", "ya", "da", "de", "mi", "mı", "mu", "mü"]);

/**
 * "İlerleme anketi" → "İlerleme Anketi", with Turkish capitals (i → İ, ı → I). For navigation labels and page
 * titles that come from a shared label; fixed ones are written that way in the code (design-rules §3).
 */
export function titleCaseTr(text: string): string {
  return text
    .split(" ")
    .map((word, index) =>
      index > 0 && SMALL_WORDS.has(word) ? word : word.replace(/^\p{L}/u, (letter) => letter.toLocaleUpperCase("tr")),
    )
    .join(" ");
}

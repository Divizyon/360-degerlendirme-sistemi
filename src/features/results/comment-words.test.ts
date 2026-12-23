import { describe, expect, it } from "vitest";

import { commentWords } from "./comment-words";

describe("commentWords", () => {
  it("counts a word once per comment, in Turkish lower case, without common words", () => {
    expect(commentWords(["İletişim güçlü, iletişim açık çünkü dinliyor.", "Ekipte İLETİŞİM için çok çalışıyor.", "Çünkü sakin."])).toEqual([
      { word: "iletişim", count: 2 },
    ]);
  });

  it("counts the same text only once", () => {
    expect(commentWords(["Düzenli çalışıyor.", "Düzenli çalışıyor."])).toEqual([]);
  });
});

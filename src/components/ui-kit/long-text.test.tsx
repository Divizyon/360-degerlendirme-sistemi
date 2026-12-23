import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LongText } from "./long-text";

const LONG = "Uzun soru metni ".repeat(25).trim();

describe("LongText", () => {
  it("renders the whole text, wrapped and cut by CSS only", () => {
    const html = renderToStaticMarkup(<LongText text={LONG} />);
    expect(html).toContain(LONG);
    expect(html).toContain("line-clamp-3");
    expect(html).toContain("wrap-anywhere");
    // The button comes after measuring in the browser, only when the text is really cut.
    expect(html).not.toContain("Devamını göster");
  });

  it("can be the label of a field and can cut after two lines", () => {
    const html = renderToStaticMarkup(<LongText text="Kısa soru" htmlFor="soru-1" lines={2} />);
    expect(html).toMatch(/<label for="soru-1" class="[^"]*line-clamp-2[^"]*">Kısa soru<\/label>/);
  });
});

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./actions", () => ({ searchSuggestionsAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const { SearchBox } = await import("./search-box");

describe("SearchBox", () => {
  it("is an enabled search form (no 'yakında') with the Ctrl K hint", () => {
    const html = renderToStaticMarkup(<SearchBox />);
    expect(html).toContain('role="search"');
    expect(html).toContain('aria-label="Ara: kişi, ekip, soru ya da dönem"');
    expect(html).not.toContain("disabled");
    expect(html).not.toContain("yakında");
    expect(html).toContain("Ctrl K");
  });
});

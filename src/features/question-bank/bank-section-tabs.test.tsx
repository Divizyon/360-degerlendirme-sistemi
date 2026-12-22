import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BankSectionTabs } from "./bank-section-tabs";
import { bankSectionHref } from "./bank-sections";

const trigger = (html: string) => html.match(/data-filter-trigger=""[^>]*>[\s\S]*?<span class="truncate[^"]*">([^<]*)</)?.[1];

describe("BankSectionTabs (Efe 23 Ara: drop-down menu like the sprint filters)", () => {
  it("shows the section as a 'Soru türü' menu with the current choice on its button", () => {
    const html = renderToStaticMarkup(<BankSectionTabs current="normal" />);
    expect(html).toContain("Soru türü");
    expect(trigger(html)).toBe("Değerlendirme soruları");
    // The default choice is not highlighted; no tab underline any more.
    expect(html).not.toContain('data-active="true"');
    expect(html).not.toContain("border-b-2");
  });

  it("highlights the inventory choice and keeps both addresses as links for no-script", () => {
    const html = renderToStaticMarkup(<BankSectionTabs current="inventory" />);
    expect(trigger(html)).toBe("Envanter soruları");
    expect(html).toContain('data-active="true"');
    expect(html).toContain(`href="${bankSectionHref("normal")}"`);
    expect(html).toContain(`href="${bankSectionHref("inventory").replace(/&/g, "&amp;")}"`);
  });
});

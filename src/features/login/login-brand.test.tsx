import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LoginBrand } from "./login-brand";

describe("LoginBrand", () => {
  const html = renderToStaticMarkup(<LoginBrand />);

  it("shows the Divizyon logo of each theme", () => {
    expect(html).toContain("/brand/divizyon-logo-dark.svg");
    expect(html).toContain("/brand/divizyon-logo-light.svg");
  });

  it("shows the product name as text with the lava fill", () => {
    expect(html).toMatch(/class="wordmark-lava [^"]*">360° Değerlendirme</);
  });
});

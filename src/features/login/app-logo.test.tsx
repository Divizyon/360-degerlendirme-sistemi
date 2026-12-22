import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AppLogo } from "./app-logo";

describe("AppLogo", () => {
  it("renders square dark SVG mark without D box in compact light mode", () => {
    const defaultHtml = renderToStaticMarkup(<AppLogo variant="light" compact />);

    expect(defaultHtml).not.toContain(">D<");
    expect(defaultHtml).not.toContain("bg-[var(--accent-default)]");
    expect(defaultHtml).toContain('src="/brand/divizyon-mark-dark.svg"');
    expect(defaultHtml).toContain('alt=""');
    expect(defaultHtml).toContain('aria-hidden="true"');
    expect(defaultHtml).toContain("size-8");

    const mobileHtml = renderToStaticMarkup(
      <AppLogo variant="light" compact compactSize="md" />,
    );

    expect(mobileHtml).toContain('src="/brand/divizyon-mark-dark.svg"');
    expect(mobileHtml).toContain("size-10");
  });

  it("renders square light SVG mark without D box in compact dark mode", () => {
    const html = renderToStaticMarkup(<AppLogo variant="dark" compact />);

    expect(html).not.toContain(">D<");
    expect(html).not.toContain("bg-[var(--accent-default)]");
    expect(html).toContain('src="/brand/divizyon-mark-light.svg"');
    expect(html).toContain('alt=""');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("size-8");
  });

  it("keeps full wordmark logos unchanged when compact is false", () => {
    const lightHtml = renderToStaticMarkup(<AppLogo variant="light" />);
    const darkHtml = renderToStaticMarkup(<AppLogo variant="dark" />);

    expect(lightHtml).toContain('src="/brand/divizyon-logo-dark.svg"');
    expect(lightHtml).toContain('alt="Divizyon"');
    expect(lightHtml).toContain("360° Değerlendirme");

    expect(darkHtml).toContain('src="/brand/divizyon-logo-light.svg"');
    expect(darkHtml).toContain('alt="Divizyon"');
    expect(darkHtml).toContain("360° Değerlendirme");
  });
});

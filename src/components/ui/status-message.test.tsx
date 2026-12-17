import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { StatusMessage, type StatusMessageVariant } from "./status-message";

const render = (variant: StatusMessageVariant, extra: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    <StatusMessage variant={variant} {...extra}>
      Mesaj metni
    </StatusMessage>,
  );

describe("StatusMessage", () => {
  it.each([
    ["success", "status", "--status-success-fg", "lucide-circle-check"],
    ["info", "status", "--status-info-fg", "lucide-info"],
    ["warning", "status", "--status-warning-fg", "lucide-circle-alert"],
    ["error", "alert", "--status-error-fg", "lucide-circle-x"],
  ] as const)("%s: role=%s, kendi rengi ve ikonu", (variant, role, token, icon) => {
    const html = render(variant);
    expect(html).toContain(`role="${role}"`);
    expect(html).toContain(`text-[var(${token})]`);
    expect(html).toContain(icon);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("Mesaj metni");
  });

  it("varsayılan olarak <p>, istenirse <div> ve kutu görünümü", () => {
    expect(render("info")).toMatch(/^<p /);
    const box = render("warning", { as: "div", appearance: "box" });
    expect(box).toMatch(/^<div /);
    expect(box).toContain("border");
    expect(box).toContain("color-mix(in_srgb,var(--status-warning-fg)");
  });

  it("id gibi ek özellikleri taşır (aria-describedby için)", () => {
    expect(render("error", { id: "alan-hata" })).toContain('id="alan-hata"');
  });
});

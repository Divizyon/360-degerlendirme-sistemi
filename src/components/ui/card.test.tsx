import { renderToStaticMarkup } from "react-dom/server";
import { Inbox } from "lucide-react";
import { describe, expect, it } from "vitest";

import { CardTitle } from "./card";
import { EmptyState } from "./empty-state";

describe("CardTitle", () => {
  it("başlığı varsayılan olarak h3 üretir", () => {
    expect(renderToStaticMarkup(<CardTitle>Başlık</CardTitle>)).toMatch(/^<h3 .*<\/h3>$/);
  });

  it("as ile başlık düzeyi değişir, h1 dışında kart başlığı boyutu korunur", () => {
    const h2 = renderToStaticMarkup(<CardTitle as="h2">Başlık</CardTitle>);
    expect(h2).toMatch(/^<h2 /);
    expect(h2).toContain("text-h3");

    const h1 = renderToStaticMarkup(<CardTitle as="h1">Başlık</CardTitle>);
    expect(h1).toMatch(/^<h1 /);
    expect(h1).toContain("text-h1");
  });
});

describe("EmptyState", () => {
  it("başlığı varsayılan olarak h2, titleAs ile h3 üretir", () => {
    expect(renderToStaticMarkup(<EmptyState icon={<Inbox />} title="Boş" description="Kayıt yok." />)).toContain("<h2 ");
    expect(renderToStaticMarkup(<EmptyState icon={<Inbox />} titleAs="h3" title="Boş" description="Kayıt yok." />)).toContain("<h3 ");
  });
});

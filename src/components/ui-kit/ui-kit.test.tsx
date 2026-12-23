import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Donut } from "./donut";
import { Gauge } from "./gauge";
import { KpiCard } from "./kpi-card";
import { MeterBar } from "./meter-bar";
import { PageHeader } from "./page-header";
import { ProgressRing } from "./progress-ring";

describe("ui-kit components", () => {
  it("ProgressRing is a progressbar with a rounded, clamped value and center content", () => {
    const html = renderToStaticMarkup(
      <ProgressRing percent={72.4} label="Tamamlama oranı">
        <span>%72</span>
      </ProgressRing>,
    );
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-label="Tamamlama oranı"');
    expect(html).toContain('aria-valuenow="72"');
    expect(html).toContain("<span>%72</span>");

    const over = renderToStaticMarkup(<ProgressRing percent={130} label="x" />);
    expect(over).toContain('aria-valuenow="100"');
  });

  it("ProgressRing draws no progress arc at 0%", () => {
    const html = renderToStaticMarkup(<ProgressRing percent={0} label="x" />);
    expect(html.match(/<circle/g)).toHaveLength(1);
  });

  it("Donut names every segment and skips empty ones", () => {
    const html = renderToStaticMarkup(
      <Donut
        label="İlişki türüne göre"
        segments={[
          { label: "Öz", value: 3, color: "var(--chart-self)" },
          { label: "Akran", value: 0, color: "var(--chart-peer)" },
        ]}
      />,
    );
    expect(html).toContain('role="img"');
    expect(html).toContain("İlişki türüne göre: Öz 3, Akran 0");
    expect(html).toContain("<title>Öz: 3</title>");
    expect(html).not.toContain("<title>Akran: 0</title>");
  });

  it("Gauge shows the value with a Turkish decimal comma", () => {
    const html = renderToStaticMarkup(<Gauge value={3.46} label="Genel puan" />);
    expect(html).toContain('aria-label="Genel puan: 3,5"');
    expect(html).toContain(">1</text>");
    expect(html).toContain(">5</text>");
  });

  it("KpiCard lists label, value and hint as a description list", () => {
    const html = renderToStaticMarkup(<KpiCard label="Taslak" value={3} hint="Yayına hazır" />);
    expect(html).toContain("<dt");
    expect(html).toContain(">Taslak</dt>");
    expect(html).toContain(">3</dd>");
    expect(html).toContain(">Yayına hazır</dd>");
  });

  it("MeterBar is decorative without a label and a progressbar with one", () => {
    expect(renderToStaticMarkup(<MeterBar percent={40} />)).toContain('aria-hidden="true"');
    const labelled = renderToStaticMarkup(<MeterBar percent={40} label="İlerleme" />);
    expect(labelled).toContain('role="progressbar"');
    expect(labelled).toContain("width:40%");
  });

  it("PageHeader renders h1, description and actions", () => {
    const html = renderToStaticMarkup(
      <PageHeader title="Dönemler" description="Açıklama" actions={<button>Yeni</button>} titleId="t" />,
    );
    expect(html).toContain('<h1 id="t">Dönemler</h1>');
    expect(html).toContain("Açıklama</p>");
    expect(html).toContain("<button>Yeni</button>");
  });

  it("PageHeader without description or actions is only the h1 (Efe 23 Ara: the title sits in the top band)", () => {
    expect(renderToStaticMarkup(<PageHeader title="Dönemler" titleId="t" />)).toBe('<h1 id="t">Dönemler</h1>');
  });

  it("PageHeader with actions but no description puts the actions at the content's left edge beside the menu", () => {
    const html = renderToStaticMarkup(<PageHeader title="Genel bakış" actions={<button>Seç</button>} />);
    expect(html).toContain("<h1>Genel bakış</h1>");
    expect(html).toContain("ml-auto");
    expect(html).toContain("group-has-[[data-app-nav=sidebar]]/shell:sm:ml-0");
    expect(html).not.toContain('<div class="min-w-0">');
  });
});

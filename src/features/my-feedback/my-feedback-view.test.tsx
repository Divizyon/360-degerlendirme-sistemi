import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MY_FEEDBACK_MESSAGES, type MyFeedbackPageData } from "./load-my-feedback";
import { MyFeedbackView } from "./my-feedback-view";

const fullData: MyFeedbackPageData = {
  periods: [
    { id: "p2", label: "Sprint 2 · Squad Alfa" },
    { id: "p1", label: "Sprint 1 · Squad Alfa" },
  ],
  selectedPeriod: { id: "p2", label: "Sprint 2 · Squad Alfa" },
  hasFeedback: true,
  overallScore: 4.25,
  competencies: [
    { competencyId: "c1", name: "Geri bildirim", score: 4.5 },
    { competencyId: "c2", name: "İletişim", score: null },
  ],
  comments: [
    { text: "Çok destekleyiciydi.", kind: "strength" },
    { text: "Toplantılar verimli geçiyor.", kind: "improvement" },
    { text: "Türsüz eski yorum.", kind: "unspecified" },
  ],
};

describe("MyFeedbackView", () => {
  it("dönem çiplerini, genel puanı, kelime bulutunu, düz yorum listesini ve anonimlik notunu gösterir; yetkinlik kartını kaldırmıştır", () => {
    const html = renderToStaticMarkup(<MyFeedbackView data={fullData} />);

    expect(html).toContain("Sprint 2 · Squad Alfa");
    expect(html).toContain("Genel puan");
    expect(html).toContain("4,3");
    expect(html).not.toContain("Yetkinlik bazında");
    // Efe (23 Ara): no separate anonymity box; the comments' badge says it.
    expect(html).not.toContain(MY_FEEDBACK_MESSAGES.anonymityNote);
    expect(html).toContain("Yorumlar anonimdir");

    // Kelime bulutu tek yerde ve açık uçlu yorumların üstünde yer alır.
    const cloudMatches = html.match(/Seni anlatan kelimeler/g) ?? [];
    expect(cloudMatches).toHaveLength(1);
    const cloudIdx = html.indexOf("Seni anlatan kelimeler");
    const commentsIdx = html.indexOf("Açık uçlu geri bildirimler");
    expect(cloudIdx).toBeGreaterThan(-1);
    expect(commentsIdx).toBeGreaterThan(cloudIdx);

    // Dönem seçimi ortak açılır seçimle; seçili dönem işaretli, diğeri ?donem= bağlantısı.
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toMatch(/<a href="\?donem=p2" aria-current="page"[^>]*>Sprint 2 · Squad Alfa/);
    expect(html).toMatch(/<a href="\?donem=p1" class="underline">Sprint 1 · Squad Alfa/);

    // Yorum sırası korunur, tarih elemanı yoktur.
    const firstIdx = html.indexOf("Çok destekleyiciydi.");
    const secondIdx = html.indexOf("Toplantılar verimli geçiyor.");
    expect(firstIdx).toBeGreaterThan(-1);
    expect(secondIdx).toBeGreaterThan(firstIdx);
    expect(html).not.toContain("<time");

    // Eşik / yetersiz kişi uyarısı yoktur (#59).
    expect(html.toLocaleLowerCase("tr")).not.toContain("yeterli");
    expect(html).not.toContain("3'ten az");
  });

  it("dönemde geri bildirim yoksa boş durum mesajını ve dönem çiplerini gösterir", () => {
    const html = renderToStaticMarkup(
      <MyFeedbackView
        data={{
          periods: [{ id: "p2", label: "Sprint 2 · Squad Alfa" }],
          selectedPeriod: { id: "p2", label: "Sprint 2 · Squad Alfa" },
          hasFeedback: false,
          overallScore: null,
          competencies: [],
          comments: [],
        }}
      />,
    );

    expect(html).toContain(MY_FEEDBACK_MESSAGES.noFeedback);
    expect(html).not.toContain(MY_FEEDBACK_MESSAGES.anonymityNote);
    expect(html).toContain("Sprint 2 · Squad Alfa");
    expect(html.toLocaleLowerCase("tr")).not.toContain("yeterli");
  });

  it("hiç yayımlanmış dönem yoksa boş durum gösterir", () => {
    const html = renderToStaticMarkup(
      <MyFeedbackView
        data={{
          periods: [],
          selectedPeriod: null,
          hasFeedback: false,
          overallScore: null,
          competencies: [],
          comments: [],
        }}
      />,
    );

    expect(html).toContain(MY_FEEDBACK_MESSAGES.noFeedback);
    expect(html).toContain(MY_FEEDBACK_MESSAGES.anonymityNote);
  });

  it("yalnızca yorum varsa puanlarda — gösterir ve yorumları listeler", () => {
    const html = renderToStaticMarkup(
      <MyFeedbackView
        data={{
          periods: [{ id: "p2", label: "Sprint 2 · Squad Alfa" }],
          selectedPeriod: { id: "p2", label: "Sprint 2 · Squad Alfa" },
          hasFeedback: true,
          overallScore: null,
          competencies: [{ competencyId: "c1", name: "İletişim", score: null }],
          comments: [{ text: "Sadece yazılı yorum", kind: "unspecified" }],
        }}
      />,
    );

    expect(html.match(/—/g)).toHaveLength(1);
    expect(html).toContain("Sadece yazılı yorum");
  });

  it("yorumlar boşsa kelime bulutu kartını göstermez", () => {
    const html = renderToStaticMarkup(
      <MyFeedbackView
        data={{
          ...fullData,
          comments: [],
        }}
      />,
    );

    expect(html).not.toContain("Seni anlatan kelimeler");
    expect(html).not.toContain("Henüz veri yok.");
  });
});

describe("MyFeedbackView kelime bulutu", () => {
  it("tek renktir (--text-primary); değerlendirici türü renkleri kullanılmaz (Efe 23 Ara)", () => {
    const html = renderToStaticMarkup(<MyFeedbackView data={fullData} />);
    expect(html).toContain("Seni anlatan kelimeler");
    expect(html).not.toMatch(/--chart-mentor|--chart-self|--status-success-fg|--accent-text/);
  });
});

describe("MyFeedbackView yorum türü (UI 13)", () => {
  it("sekmeleri sayılarla gösterir, Tümü türsüz yorumu da içerir, Faydalı düğmesi yok", () => {
    const html = renderToStaticMarkup(<MyFeedbackView data={fullData} />);
    const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(text).toContain("Tümü · 3");
    expect(text).toContain("Güçlü yönler · 1");
    expect(text).toContain("Gelişim önerileri · 1");
    expect(html).toContain("Türsüz eski yorum.");
    expect(html).toContain("Gelişim önerisi");
    expect(html).not.toContain("Faydalı");
  });

  it("yorum kartında yetkinlik adı etiketini gösterir (get_my_feedback_comments_v3)", () => {
    const html = renderToStaticMarkup(
      <MyFeedbackView
        data={{
          ...fullData,
          comments: [{ text: "Çok açık iletişim kuruyor.", kind: "strength", competencyName: "Liderlik" }],
        }}
      />,
    );
    expect(html).toContain("Liderlik");
    expect(html).toContain("Çok açık iletişim kuruyor.");
    expect(html).toContain("Güçlü yön");
  });

  it("aynı yorumu tek kartta ×N sayısıyla gösterir; kartlarda 'Üye · anonim' yazmaz (Efe 23 Ara)", () => {
    const same = { text: "Haftalık birebir daha düzenli olabilir.", kind: "improvement" as const, competencyName: "İletişim" };
    const html = renderToStaticMarkup(
      <MyFeedbackView data={{ ...fullData, comments: [same, same, same, { text: "Tek yorum.", kind: "strength" }] }} />,
    );
    expect(html.match(/Haftalık birebir daha düzenli olabilir\./g)).toHaveLength(1);
    expect(html).toContain("×3");
    expect(html).toContain("3 kez yazıldı");
    expect(html.match(/data-slot="comment-count"/g)).toHaveLength(1);
    // Sekme sayıları yorum başınadır.
    expect(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")).toContain("Tümü · 4");
    expect(html).not.toContain("Üye · anonim");
    expect(html).toContain("Yorumlar anonimdir");
  });
});

describe("MyFeedbackView önceki dönem farkı", () => {
  it("önceki dönem varsa genel ve yetkinlik farkını gösterir, yoksa göstermez", () => {
    const data = {
      periods: [
        { id: "p2", label: "Sprint 2 · Squad Alfa" },
        { id: "p1", label: "Sprint 1 · Squad Alfa" },
      ],
      selectedPeriod: { id: "p2", label: "Sprint 2 · Squad Alfa" },
      hasFeedback: true,
      overallScore: 4,
      competencies: [{ competencyId: "c1", name: "İletişim", score: 3.8 }],
      comments: [],
    };
    const withPrevious = renderToStaticMarkup(
      <MyFeedbackView data={data} previous={{ overallScore: 3.6, competencies: [{ competencyId: "c1", score: 3.9 }] }} />,
    );
    expect(withPrevious).toContain("+0,4");
    expect(withPrevious).toContain("önceki döneme göre");
    expect(withPrevious).not.toContain("Yetkinlik bazında");
    expect(withPrevious).not.toContain("−0,1");
    // Pasif "Yakında" sekme ve "Faydalı" düğmesi kalktı (UI 13, karar #83 S6).
    expect(withPrevious).not.toContain("Yakında");

    const without = renderToStaticMarkup(<MyFeedbackView data={data} />);
    expect(without).not.toContain("önceki döneme göre");
  });
});

describe("MyFeedbackView embedded modu", () => {
  it("gömülüyken başlık çizmez (sekme adı söyler, Efe 23 Ara); dönem seçimi sayfanın üst barındadır", () => {
    const html = renderToStaticMarkup(
      <MyFeedbackView data={fullData} embedded />,
    );

    expect(html).not.toContain("<h1");
    expect(html).not.toContain("Gelen geri bildirimler");
    expect(html).not.toContain("Seninle ilgili yayımlanmış");
    expect(html).not.toContain("?donem=p1");
  });

  it("dönem yokken embedded modda da başlık çizmez, boş durumu gösterir", () => {
    const html = renderToStaticMarkup(
      <MyFeedbackView
        data={{
          periods: [],
          selectedPeriod: null,
          hasFeedback: false,
          overallScore: null,
          competencies: [],
          comments: [],
        }}
        embedded
      />,
    );

    expect(html).not.toContain("<h1");
    expect(html).not.toContain("Gelen geri bildirimler");
    expect(html).toContain('data-slot="empty-state"');
    expect(html).toContain(MY_FEEDBACK_MESSAGES.noFeedback);
  });
});

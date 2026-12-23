# ADR-0006: Arayüz için Tailwind CSS v4 ve shadcn/ui

**Tarih:** 2026-11-26
**Karar veren:** Tech Lead
**Kaynak:** 360° Tech Stack ve Mimari → Tech Stack (Arayüz)

## Durum
Kabul edildi

Güncelleme: 2026-12-12 (font ve renkler `docs/design/design-rules.md` ile belirlendi)

Güncelleme: 2026-12-19 (koyu tema eklendi, CU-z8r3fedk9n)

Güncelleme: 2026-12-23 (koyu tema Tech Lead tarafından onaylandı; `cn` paketi karara eklendi)

## Bağlam
Ekranların hızlı ve tutarlı yapılması gerekiyor. Yapay zekâ araçlarının yaygın arayüz kütüphanelerinde daha iyi kod ürettiği biliniyor. Sonuç ekranları grafik ve tamamlama oranı gösterecek.

## Karar
Stil için Tailwind CSS v4, bileşenler için shadcn/ui (Base UI altyapısı, lucide-react ikonlar) kullanılır. Açık ve koyu tema vardır (2026-12-19 güncellemesi). Grafikler shadcn Chart (Recharts v3 tabanlı), tamamlama oranı Progress bileşeni ile gösterilir. Tailwind sınıflarını birleştirmek için shadcn'in kendi `cn` paketi kullanılır; `src/lib/utils.ts` onu dışa aktarır (2026-12-23 güncellemesi, Tech Lead onayı).

Font ve renkler `docs/design/design-rules.md` (v3, Divizyon teması) ile belirlendi: başlıklar Manrope, gövde Inter; ikisi de `next/font` ile `app/layout.tsx`'te yüklenir. Renk, boşluk ve köşe değerleri `app/globals.css`'teki token'lardan verilir, kodda ham hex yazılmaz. Koyu tema `.dark` sınıfı ile açılır: `app/globals.css`'te `@custom-variant dark` tanımlı, koyu renk token'ları `.dark` bloğunda ezilir. Seçim `src/features/login/theme-toggle.tsx` ile yapılır ve tarayıcıda saklanır; kayıt yoksa işletim sisteminin tercihi kullanılır. Sayfa açılmadan önce çalışan küçük bir script (`theme.ts`) temayı uygular, böylece açılışta renk yanıp sönmez. Bileşenler yine yalnız token kullanır, ham renk yazılmaz. Yeni paket eklenmedi.

Tasarım kurallarında PO onayı bekleyen notlar (marka rengi birliği, sitedeki yazı tipiyle uyum vb.) o dosyanın 10. bölümünde tutulur; bu ADR'yi değiştirmez.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Bileşenleri sıfırdan yazmak:** Zaman alır, tutarlılık düşer.
- **Ayrı grafik kütüphanesi:** shadcn Chart zaten Recharts üzerine kurulu, ek parça gerekmez.

## Sonuçlar
- **Neyi kolaylaştırıyor:** Hazır bileşenler repoya kopyalanır, istenildiği gibi değiştirilebilir. Tasarım tutarlı kalır.
- **Neyi zorlaştırıyor:** Tasarım kurallarındaki açık notlar (10. bölüm) kapanana kadar bazı renkler öneri olarak kalır. Her yeni ekran iki temada da kontrol edilmelidir.

## Sahibi
Tech Lead (Ahmet Özçelik); tasarım kuralları (`docs/design/design-rules.md`) için Tech Lead'ler

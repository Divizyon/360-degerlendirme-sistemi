# ADR-0006: Arayüz için Tailwind CSS v4 ve shadcn/ui

**Tarih:** 2026-11-26
**Karar veren:** Tech Lead
**Kaynak:** 360° Tech Stack ve Mimari → Tech Stack (Arayüz)

## Durum
Kabul edildi

Güncelleme: 2026-12-12 (font ve renkler `docs/design/design-rules.md` ile belirlendi)

## Bağlam
Ekranların hızlı ve tutarlı yapılması gerekiyor. Yapay zekâ araçlarının yaygın arayüz kütüphanelerinde daha iyi kod ürettiği biliniyor. Sonuç ekranları grafik ve tamamlama oranı gösterecek.

## Karar
Stil için Tailwind CSS v4, bileşenler için shadcn/ui (Base UI altyapısı, lucide-react ikonlar) kullanılır. Yalnızca açık tema vardır. Grafikler shadcn Chart (Recharts v3 tabanlı), tamamlama oranı Progress bileşeni ile gösterilir.

Font ve renkler `docs/design/design-rules.md` (v3, Divizyon teması) ile belirlendi: başlıklar Manrope, gövde Inter; ikisi de `next/font` ile `app/layout.tsx`'te yüklenir. Renk, boşluk ve köşe değerleri `app/globals.css`'teki token'lardan verilir, kodda ham hex yazılmaz. Tasarım kurallarında PO onayı bekleyen notlar (marka rengi birliği, sitedeki yazı tipiyle uyum vb.) o dosyanın 10. bölümünde tutulur; bu ADR'yi değiştirmez.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Bileşenleri sıfırdan yazmak:** Zaman alır, tutarlılık düşer.
- **Ayrı grafik kütüphanesi:** shadcn Chart zaten Recharts üzerine kurulu, ek parça gerekmez.

## Sonuçlar
- **Neyi kolaylaştırıyor:** Hazır bileşenler repoya kopyalanır, istenildiği gibi değiştirilebilir. Tasarım tutarlı kalır.
- **Neyi zorlaştırıyor:** Tasarım kurallarındaki açık notlar (10. bölüm) kapanana kadar bazı renkler öneri olarak kalır. Koyu tema yok.

## Sahibi
Tech Lead (Ahmet Özçelik); tasarım kuralları (`docs/design/design-rules.md`) için Tech Lead'ler

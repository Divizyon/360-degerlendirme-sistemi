# ADR-0006: Arayüz için Tailwind CSS v4 ve shadcn/ui

**Tarih:** 2026-11-26
**Karar veren:** Tech Lead
**Kaynak:** 360° Tech Stack ve Mimari → Tech Stack (Arayüz)

## Durum
Kabul edildi (font ve renkler karar bekliyor)

## Bağlam
Ekranların hızlı ve tutarlı yapılması gerekiyor. Yapay zekâ araçlarının yaygın arayüz kütüphanelerinde daha iyi kod ürettiği biliniyor. Sonuç ekranları grafik ve tamamlama oranı gösterecek.

## Karar
Stil için Tailwind CSS v4, bileşenler için shadcn/ui (Base UI altyapısı, lucide-react ikonlar) kullanılır. Yalnızca açık tema vardır. Grafikler shadcn Chart (Recharts v3 tabanlı), tamamlama oranı Progress bileşeni ile gösterilir. Font ve renkler ortak tasarım kuralları yazılınca belirlenecek, font `next/font` ile yüklenecek.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Bileşenleri sıfırdan yazmak:** Zaman alır, tutarlılık düşer.
- **Ayrı grafik kütüphanesi:** shadcn Chart zaten Recharts üzerine kurulu, ek parça gerekmez.

## Sonuçlar
- **Neyi kolaylaştırıyor:** Hazır bileşenler repoya kopyalanır, istenildiği gibi değiştirilebilir. Tasarım tutarlı kalır.
- **Neyi zorlaştırıyor:** Font ve renk kararı gelene kadar görünüm kesinleşmez. Koyu tema yok.

## Sahibi
Tech Lead (Ahmet Özçelik); font ve renkler için Tech Lead'ler (ortak tasarım kuralları)

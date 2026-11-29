# ADR-0012: CSV ve Excel aktarımı Storage üzerinden

**Tarih:** 2026-11-27
**Karar veren:** Tech Lead
**Kaynak:** 360° Tech Stack ve Mimari → Tech Stack (Veri ve kimlik), Sistem Mimarisi · 03-360-Degerlendirme (Epic 2)

## Durum
Kısmen kabul edildi (okuma kütüphanesi karar bekliyor)

## Bağlam
Epic 2'de program ekibi Başlangıç Envanteri ve Google Forms akran değerlendirmesi sonuçlarını sisteme aktaracak (F2.1, F2.2). Eşleşmeyen ve eksik kayıtlar gösterilmeli (F2.4). Bu dosyalar kişisel veri içeriyor.

## Karar
Envanter ve Google Forms sonuçları CSV ya da Excel olarak aktarılır. Dosya önce Supabase Storage'da özel bucket'a kaydedilir. Sonra sunucu dosyayı oradan okur, her satırı Zod şemasıyla doğrular ve veritabanına yazar. Aktarım tarayıcıda işlenmez. Hangi okuma kütüphanesinin kullanılacağı henüz belirlenmedi.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Dosyayı tarayıcıda okuyup işlemek:** Hassas veri tarayıcıda kalır, doğrulama atlatılabilir.
- **Dosyayı kaydetmeden doğrudan işlemek:** Hata olursa yeniden denemek ve sonradan kontrol etmek için kaynak dosya kalmaz.

## Sonuçlar
- **Neyi kolaylaştırıyor:** Aktarılan dosya saklandığı için tekrar işlenebilir. Her satır sunucuda doğrulanır.
- **Neyi zorlaştırıyor:** İki adımlı akış (yükle, sonra işle). Okuma kütüphanesi seçilene kadar uygulama başlayamaz.

## Sahibi
Tech Lead (Ahmet Özçelik)

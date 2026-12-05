# ADR-0012: CSV ve Excel aktarımı Storage üzerinden

**Tarih:** 2026-11-27
**Karar veren:** Tech Lead
**Kaynak:** 360° Tech Stack ve Mimari → Tech Stack (Veri ve kimlik), Sistem Mimarisi · 03-360-Degerlendirme (Epic 2)

## Durum
Kabul edildi

Güncelleme: 2026-12-05 (okuma kütüphanesi, soru yüklemesi, ortak kod, sınırlar)

## Bağlam
Epic 2'de program ekibi Başlangıç Envanteri ve Google Forms akran değerlendirmesi sonuçlarını sisteme aktaracak (F2.1, F2.2). Eşleşmeyen ve eksik kayıtlar gösterilmeli (F2.4). Bu dosyalar kişisel veri içeriyor.

Epic 1'de program ekibi soruları dosyayla toplu yükleyecek (US 1.2.6). Bu dosyada kişisel veri yok, ama satır doğrulama ve hata listesi ihtiyacı Epic 2 aktarımlarıyla aynı.

## Karar
Envanter ve Google Forms sonuçları CSV ya da Excel olarak aktarılır. Dosya önce Supabase Storage'da özel bucket'a kaydedilir. Sonra sunucu dosyayı oradan okur, her satırı Zod şemasıyla doğrular ve veritabanına yazar. Aktarım tarayıcıda işlenmez. CSV için `papaparse`, Excel için `read-excel-file` kullanılır.

Soru yüklemesi de aynı akışla yapılır: önce Storage, sonra sunucu.

Dosya okuma, satır doğrulama ve “satır no + neden” hata listesi `src/lib/import/` altında ortak koddur; Epic 1 ve Epic 2 aktarımları bunu kullanır.

Varsayılan sınır: dosya en fazla 5 MB, en fazla 5.000 satır. Her aktarım kendi sınırını parametre olarak verir.

Her yükleme `deg360.imports` tablosuna kaydedilir. Ne yüklendiği `kind` alanında tutulur (`questions` / `baseline_inventory` / `peer_import`). `source` yalnızca envanter ve akran aktarımında zorunludur. (`kind` alanının migration'ı `divizyon-veri`'de eklenecek.)

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Dosyayı tarayıcıda okuyup işlemek:** Hassas veri tarayıcıda kalır, doğrulama atlatılabilir.
- **Dosyayı kaydetmeden doğrudan işlemek:** Hata olursa yeniden denemek ve sonradan kontrol etmek için kaynak dosya kalmaz.
- **`xlsx` (SheetJS):** npm'deki sürüm (0.18.5) eski, yüksek önem dereceli 2 güvenlik açığı var.
- **`exceljs`:** Son sürüm 2024'te çıktı, bağımlılıklarında güvenlik açığı var.
- **Soru dosyasını doğrudan Server Action'a göndermek:** Dosya saklanmaz, tekrar işlenemez ve ikinci bir aktarım akışı oluşur.

## Sonuçlar
- **Neyi kolaylaştırıyor:** Aktarılan dosya saklandığı için tekrar işlenebilir. Her satır sunucuda doğrulanır.
- **Neyi zorlaştırıyor:** İki adımlı akış (yükle, sonra işle). Ortak kodun (`lib/import`) bütün aktarımlara uyacak şekilde yazılması gerekir.

## Sahibi
Tech Lead (Ahmet Özçelik)

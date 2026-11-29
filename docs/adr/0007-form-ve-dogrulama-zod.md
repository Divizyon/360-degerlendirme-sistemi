# ADR-0007: Form ve doğrulama için Zod 4 ve React Hook Form 7

**Tarih:** 2026-11-26
**Karar veren:** Tech Lead
**Kaynak:** 360° Tech Stack ve Mimari → Tech Stack, API

## Durum
Kabul edildi

## Bağlam
Dönem açma, soru belirleme, değerlendirme gönderme ve dosya aktarımında kullanıcıdan veri alınıyor. Tarayıcıdan gelen veriye güvenilemez, sunucuda tekrar kontrol edilmeli.

## Karar
Form durumu React Hook Form 7 ile yönetilir. Doğrulama Zod 4 şemalarıyla yapılır; şemalar her epic'in `schemas.ts` dosyasındadır. Aynı şema tarayıcıda anında geri bildirim için, sunucuda ise zorunlu doğrulama için kullanılır. Hata mesajları Türkçe ve şemanın içinde yazılır. Aktarılan CSV/Excel dosyalarındaki her satır da Zod şemasından geçer.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Yalnızca tarayıcıda doğrulama:** Kolayca atlatılabilir. Sunucu her veriyi yeniden doğrulamalı.
- **Tarayıcı ve sunucu için ayrı kurallar:** Kurallar zamanla birbirinden kayar. Tek şema her iki tarafta çalışıyor.

## Sonuçlar
- **Neyi kolaylaştırıyor:** Kural tek yerde. Tipler şemadan üretilir.
- **Neyi zorlaştırıyor:** Her form ve aktarım için şema yazmak gerekir.

## Sahibi
Tech Lead (Ahmet Özçelik)

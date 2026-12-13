# ADR-0003: Veritabanı, giriş ve dosya için ortak Supabase

**Tarih:** 2026-11-27
**Karar veren:** Teknik Liderlik + Tech Lead'ler (ortak karar)
**Kaynak:** 360° Tech Stack ve Mimari → Tech Stack, Veritabanı, Squad Entegrasyonu · 01-Ortak-Kararlar

## Durum
Kabul edildi

## Bağlam
Dört ürün (Günlük, 360, Marketplace, Program İzleme) aynı katılımcı, ekip, mentor ve sprint verisini kullanıyor. Ortak kararlara göre ayrı katılımcı listesi tutulmayacak ve üç ürün tek girişle çalışacak.

## Karar
Dört ürün tek bir Supabase'i (PostgreSQL) paylaşır, `dev` ve `demo` olmak üzere iki ortamı vardır. Her squad kendi şemasına yazar; 360'ın şeması `deg360`, ortak veri `ortak` şemasındadır (ör. kişiler `ortak.users` tablosunda). Giriş için Supabase Auth, dosyalar için Supabase Storage (özel bucket, imzalı URL) kullanılır. Bağlantı `supabase-js` + `@supabase/ssr` ile yapılır, ORM kullanılmaz. Tipler Supabase CLI ile üretilir, elle yazılmaz.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Her ürüne ayrı veritabanı:** Ortak veri kopyalanırdı. "Ayrı katılımcı listesi tutmayın" kuralına ters.
- **Kendi giriş servisimizi yazmak:** Ek iş ve güvenlik riski. Supabase Auth hazır.
- **Ayrı dosya servisi:** Ek parça. Supabase Storage yeterli.
- **ORM kullanmak:** Ek katman. Tipler zaten veritabanından üretiliyor.

## Sonuçlar
- **Neyi kolaylaştırıyor:** Ortak veri tek yerde. Günlük, 360 ve Marketplace aynı hesapla giriş yapar. Sunucu yönetimi yok.
- **Neyi zorlaştırıyor:** Diğer squad'larla koordinasyon gerekir; veri biçimi değişmeden önce karşı squad'a sorulur. Önizleme ortak `dev` veritabanına yazar, yalnızca test hesaplarıyla denenmeli.

## Sahibi
Ortak katman ekibi (360'tan katılacak kişi belirlenecek) + Tech Lead

# ADR-0011: Kod içi adlandırma İngilizce

**Tarih:** 2026-11-26
**Karar veren:** Tech Lead
**Kaynak:** 360° Tech Stack ve Mimari → Tech Stack (Uygulama)

## Durum
Kabul edildi

## Bağlam
Ürün ve ekip Türkçe çalışıyor, ama kütüphaneler, örnekler ve yapay zekâ araçları İngilizce ağırlıklı. Adlandırmanın tek dilde ve tutarlı olması gerekiyor.

## Karar
Dosya, fonksiyon ve değişken adları İngilizce yazılır. Türkçe terimlerin karşılıkları `AGENTS.md` sözlüğünde tutulur. Veritabanı şema adları ortak kararla Türkçe kalır (ör. `deg360`, `gunluk`). Kullanıcıya gösterilen hata mesajları Türkçedir.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Tamamen Türkçe adlandırma:** Kütüphane adlarıyla karışır, yapay zekâ araçları tutarsız üretir.
- **Karışık kullanım:** Aynı kavram iki adla anılır, kod okumak zorlaşır.

## Sonuçlar
- **Neyi kolaylaştırıyor:** Kod tutarlı, araçlar aynı düzende üretir.
- **Neyi zorlaştırıyor:** Terim sözlüğünün güncel tutulması gerekir.

## Sahibi
Tech Lead (Ahmet Özçelik)

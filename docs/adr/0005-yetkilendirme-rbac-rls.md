# ADR-0005: Yetkilendirme sunucuda RBAC, veritabanında RLS

**Tarih:** 2026-11-25
**Karar veren:** Tech Lead
**Kaynak:** 360° Tech Stack ve Mimari → API, Veritabanı · 01-Ortak-Kararlar (kural 4-6)

## Durum
Kabul edildi

## Bağlam
Kişiye ait veri yalnızca o kişiye, mentoruna ve program ekibine gösterilmeli. Direktörlük yalnızca toplu sonucu görmeli. Kimin kime hangi puanı verdiği anlaşılmamalı (F3.2).

## Karar
Rol bazlı erişim (RBAC) kullanılır. Roller: katılımcı, mentor, program ekibi, Direktörlük, ziyaretçi. Her kişinin tek rolü vardır; bir kişi hem katılımcı hem mentor olamaz. Kontrol iki katmandır: (1) Her Server Action ilk adımda oturum ve rol kontrolü yapar, (2) Supabase RLS aynı kuralı veritabanında tekrar uygular. Bazı kurallar role ek olarak kişiye veya ekibe bakar. Ham yanıt tablosu RLS ile kapalıdır, sonuçlar yalnızca toplu okunur. Yetki kontrolünde `getClaims()` kullanılır, `getSession()` kullanılmaz.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Yalnızca arayüzde gizlemek (butonu saklamak):** Yetki sayılmaz. Server Action dışarıdan çağrılabilir.
- **Yalnızca sunucu kontrolü:** Bir kontrol unutulursa veri açığa çıkar. RLS ikinci güvenlik katmanı.

## Sonuçlar
- **Neyi kolaylaştırıyor:** Bir katman hata yapsa bile diğeri korur.
- **Neyi zorlaştırıyor:** Her kural iki yerde yazılır. Admin client RLS'yi atladığı için yalnızca sistem işlerinde kullanılır ve `AGENTS.md`'de listelenir.

## Sahibi
Tech Lead (Ahmet Özçelik); RLS politikaları için ortak katman ekibi

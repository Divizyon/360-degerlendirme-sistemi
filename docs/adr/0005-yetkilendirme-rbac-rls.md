# ADR-0005: Yetkilendirme sunucuda RBAC, veritabanında RLS

**Tarih:** 2026-11-25
**Karar veren:** Tech Lead
**Kaynak:** 360° Tech Stack ve Mimari → API, Veritabanı · 01-Ortak-Kararlar (kural 4-6)

## Durum
Kabul edildi

## Bağlam
Kişiye ait veri yalnızca o kişiye, mentoruna ve program ekibine gösterilmeli. Direktörlük ekranda yalnızca toplu sonucu (program ve ekip ortalaması) görmeli. Kimin kime hangi puanı verdiği anlaşılmamalı (F3.2).

## Karar
Rol bazlı erişim (RBAC) kullanılır. Roller: katılımcı, mentor, program ekibi, Direktörlük, ziyaretçi. Her kişinin tek rolü vardır; bir kişi hem katılımcı hem mentor olamaz. Kontrol iki katmandır: (1) Her Server Action ilk adımda oturum ve rol kontrolü yapar, (2) Supabase RLS aynı kuralı veritabanında tekrar uygular. Bazı kurallar role ek olarak kişiye veya ekibe bakar. Ham yanıt tablosu RLS ile kapalıdır, sonuçlar yalnızca toplu okunur. Yetki kontrolünde `getClaims()` kullanılır, `getSession()` kullanılmaz.

**Güncelleme (12 Aralık 2026, US 6.3.1):** Program ve ekip ortalaması kişi sonuçlarından hesaplandığı için Direktörlüğe `deg360.participant_results`, `deg360.period_results` ve `deg360.participant_type_scores` tablolarında yalnızca okuma izni verildi (divizyon-veri #223, migration `20261212170000`; PO Büşra 11 Aralık, Tech Lead Ahmet 12 Aralık). Yazma izni yoktur. Veritabanında bu okuma kişi satırlarını kapsar; "Direktörlük yalnızca toplu sonucu görür" kuralını uygulama katmanı sağlar: Direktörlüğün eriştiği ekranlar (ör. `/sonuclar/ekipler`) yalnızca ortalama gösterir, kişi ve değerlendirici bazında puan göstermez. Direktörlüğe kişi bazında sonuç gösteren yeni bir ekran bu ADR'nin güncellenmesini gerektirir.

**Güncelleme (13 Aralık 2026, US 6.3.1):** Program Geneli ortalamasında (genel puan ve her yetkinlik ayrı ayrı) ortalamaya giren katılımcı sayısı 3'ten azsa ortalama gösterilmez; ekranda "En az 3 katılımcının sonucu gerekir" yazar. Böylece program ortalaması tek kişinin puanını açık etmez (Tech Lead Ahmet, 13 Aralık; PO Büşra'nın teyidi bekleniyor). Eşik `MIN_PROGRAM_PARTICIPANT_COUNT` sabitindedir.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **Yalnızca arayüzde gizlemek (butonu saklamak):** Yetki sayılmaz. Server Action dışarıdan çağrılabilir.
- **Yalnızca sunucu kontrolü:** Bir kontrol unutulursa veri açığa çıkar. RLS ikinci güvenlik katmanı.

## Sonuçlar
- **Neyi kolaylaştırıyor:** Bir katman hata yapsa bile diğeri korur.
- **Neyi zorlaştırıyor:** Her kural iki yerde yazılır. Admin client RLS'yi atladığı için yalnızca sistem işlerinde kullanılır ve `AGENTS.md`'de listelenir.

## Sahibi
Tech Lead (Ahmet Özçelik); RLS politikaları için ortak katman ekibi

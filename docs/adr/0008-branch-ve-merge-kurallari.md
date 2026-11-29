# ADR-0008: GitHub Flow, korumalı main ve squash merge

**Tarih:** 2026-11-26
**Karar veren:** DevOps (Taha Mehmet Barut) + Tech Lead; GitHub Flow dört squad için ortak standart
**Kaynak:** 360° Tech Stack ve Mimari → Repo ve Branch Kuralları

## Durum
Kabul edildi (PR reviewer'ları karar bekliyor)

## Bağlam
`main` her zaman çalışmalı ve demoya otomatik çıkıyor. Yapay zekânın değiştirdiği her dosya PR'da okunmalı. Her değişikliğin bir ClickUp task'ına bağlanması gerekiyor.

## Karar
Branch modeli GitHub Flow'dur: `main` + kısa ömürlü `feature/` ve `fix/` dalları. Dal adı `feature/<kart-kimliği>-<kısa-ad>` biçimindedir (ör. `feature/CU-86b2kq-open-period`). Bir task, bir PR. `main` korumalıdır: doğrudan push, force push ve silme kapalıdır. PR'ı Tech Lead ya da atadığı reviewer onaylar. Kırmızı CI'lı PR birleşmez. Birleştirme squash merge ile ve yalnızca Tech Lead tarafından yapılır, Tech Lead yoksa DevOps yapar. Commit mesajı standardı (İngilizce tür öneki, Türkçe açıklama) [docs/devops.md](../devops.md) içinde tanımlıdır.

## Değerlendirilen seçenekler ve neden seçilmedikleri
- **`develop` dalı olan Git Flow:** Kısa sprintler için gereksiz karmaşık. Ek dal, ek birleştirme.
- **Doğrudan `main`'e push:** İnceleme ve otomatik kontrol atlanır, demo bozulabilir.
- **Normal merge:** `main` geçmişi dağınık olur. Squash ile bir task = tek commit.

## Sonuçlar
- **Neyi kolaylaştırıyor:** `main` temiz ve çalışır. Her commit bir task'a karşılık gelir, geri almak kolay.
- **Neyi zorlaştırıyor:** Merge yetkisi tek kişide olduğu için PR'lar Tech Lead'i bekler.

## Sahibi
Tech Lead (Ahmet Özçelik) + DevOps (Taha Mehmet Barut). Ekip kuralları `docs/kaynak-kod.md`'ye de yazılır.

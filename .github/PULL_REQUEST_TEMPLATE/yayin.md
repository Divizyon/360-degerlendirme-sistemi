<!--
Yayın PR'ı: dev → main. main demoya çıkar (docs/devops.md → Dallar, Ortamlar).
Bu şablon PR açılırken adrese ?template=yayin.md eklenerek seçilir:
https://github.com/Divizyon/360-degerlendirme-sistemi/compare/main...dev?template=yayin.md
Birleştirme yöntemi: merge commit (squash değil). Birleştirmeyi Tech Lead yapar.
-->

## Bu yayına giren PR'lar
<!--
Son yayından bu yana dev'e giren PR'lar. Listeyi çıkarmak için:
gh pr list --base dev --state merged --search "merged:>YYYY-AA-GG" --limit 200
-->
- #

## Kontroller
- [ ] `dev`'deki son `ci` çalışması yeşil (Actions → ci → `dev` dalı)
- [ ] Bu yayındaki PR'ların ihtiyaç duyduğu bütün migration'lar Supabase `demo` veritabanına uygulandı (bağlantılar aşağıda)
- [ ] Test ortamında (`dev`) yayına giren ekranlar test hesabıyla elle denendi
- [ ] Yeni ortam değişkeni yok / varsa Vercel'de Production ortamına girildi

## Migration'lar
<!-- Bu yayın için demo veritabanına uygulanan divizyon-veri PR'larının bağlantıları. Yoksa "Yok" yaz. -->

## Geri alma notu
<!-- Demoda sorun çıkarsa: docs/devops.md → Geri alma. Bu yayına özel bir durum varsa (ör. geri alınamayan migration) buraya yaz. Yoksa "Yok" yaz. -->

## Bilinen sorunlar
<!-- Bilerek yayına giren, sonraya kalan sorunlar. Yoksa "Yok" yaz. -->

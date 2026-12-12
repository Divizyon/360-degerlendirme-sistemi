#!/usr/bin/env bash
# PR'ın dal adını ve başlığını docs/devops.md kurallarına göre denetler.
# Girdi ortam değişkenlerinden okunur (PR'ı açan kişinin yazdığı değerlerdir,
# komuta gömülmez): BRANCH = dal adı, TITLE = PR başlığı, AUTHOR = PR'ı açan hesap,
# COMMITS_FILE = PR'daki commit'lerin listesi (isteğe bağlı; her satır
# "<kısa sha><TAB><gövdede CU- var mı: 1/0><TAB><ilk satır>", birleştirme commit'leri hariç).
# Kurala uymazsa hataları yazar ve 1 ile çıkar.

set -u

branch="${BRANCH:-}"
title="${TITLE:-}"
author="${AUTHOR:-}"
commits_file="${COMMITS_FILE:-}"
errors=()

# 0) Dependabot PR'ları (.github/dependabot.yml) kendi dal adı ve başlığıyla
# gelir; denetlenmez. dependabot/ dalını başka biri açamaz.
if [[ "$branch" == dependabot/* ]]; then
  if [[ "$author" == "dependabot[bot]" ]]; then
    echo "Dependabot PR'ı, adlandırma denetimi atlandı."
    exit 0
  fi
  echo "::error::dependabot/ dalları yalnızca Dependabot tarafından açılabilir (açan: $author)."
  exit 1
fi

# 1) Dal adı: <tür>/US-<story>-<kisa-ad> ya da <tür>/CU-<task>-<kisa-ad>
branch_re='^(feature|fix|chore)/(US-[0-9]+(\.[0-9]+)+|CU-[a-z0-9]+)-[a-z0-9]+(-[a-z0-9]+)*$'
if [[ ! "$branch" =~ $branch_re ]]; then
  errors+=("Dal adı kurala uymuyor: \"$branch\". Beklenen: feature|fix|chore/US-x.y.z-kisa-ad ya da feature|fix|chore/CU-<task-kimliği>-kisa-ad (kısa ad İngilizce, küçük harf, tireli).")
fi

# 2) PR başlığı: <tür>: <açıklama>
title_re='^(feat|fix|chore|docs|test|refactor|ci): (.+)$'
if [[ "$title" =~ $title_re ]]; then
  description="${BASH_REMATCH[2]}"
  # Baştaki story numaraları ("US 1.2.6", "US 1.1.1 & US 1.1.5") büyük harf
  # kuralının dışındadır; kontrol onlardan sonraki metne yapılır.
  rest="$description"
  story_prefix_re='^US [0-9]+(\.[0-9]+)+( & |, | ve | )?(.*)$'
  while [[ "$rest" =~ $story_prefix_re ]]; do
    rest="${BASH_REMATCH[3]}"
  done
  # Tamamı büyük harf olan kısaltma (ADR-0006, CSV, AC8) da kuralın dışındadır:
  # yalnızca büyük harfle başlayıp küçük harfle süren kelime ("Toplu") hatadır.
  # Kontrol bayt bayt yapılır; yerel ayardan (locale) bağımsızdır.
  first_word="${rest%% *}"
  upper_re='^([A-Z]|Ç|Ğ|İ|Ö|Ş|Ü)'
  lower_re='[a-z]|ç|ğ|ı|ö|ş|ü'
  if [[ "$first_word" =~ $upper_re && "$first_word" =~ $lower_re ]]; then
    errors+=("PR başlığındaki açıklama küçük harfle başlamalı: \"$title\".")
  fi
  if [[ "$description" == *. ]]; then
    errors+=("PR başlığı nokta ile bitmemeli: \"$title\".")
  fi
else
  errors+=("PR başlığı kurala uymuyor: \"$title\". Beklenen: <tür>: <açıklama>; tür feat, fix, chore, docs, test, refactor ya da ci.")
fi

# 3) Story dalıysa başlıkta story numarası geçmeli: US-1.2.6 → "US 1.2.6"
story_re='^(feature|fix|chore)/US-([0-9]+(\.[0-9]+)+)-'
if [[ "$branch" =~ $story_re ]]; then
  story="US ${BASH_REMATCH[2]}"
  if [[ "$title" != *"$story"* ]]; then
    errors+=("Dal bir user story'ye bağlı; PR başlığında \"$story\" geçmeli. Örnek: feat: $story kısa açıklama")
  fi
fi

# 4) Her commit'in mesajında ClickUp task kimliği (CU-<kimlik>) geçmeli;
# ClickUp commit'i bu kimlikle task'a bağlar. Birleştirme commit'leri
# (git pull origin dev) listeye hiç girmez.
if [[ -n "$commits_file" && -f "$commits_file" ]]; then
  while IFS=$'\t' read -r sha has_cu subject; do
    [[ -z "$sha" ]] && continue
    if [[ "$has_cu" != "1" ]]; then
      errors+=("Commit $sha mesajında ClickUp task kimliği yok: \"$subject\". Gövdeye task'ın kimliğini yaz (ör. CU-z8r3fe9hyq): git commit --amend ya da git rebase -i ile düzelt, sonra git push --force-with-lease.")
    fi
  done < "$commits_file"
fi

if (( ${#errors[@]} > 0 )); then
  for e in "${errors[@]}"; do
    echo "::error::$e"
  done
  echo "Kurallar: docs/devops.md → Dal adı ve Commit mesajı."
  exit 1
fi

echo "Dal adı, PR başlığı ve commit mesajları kurala uygun."

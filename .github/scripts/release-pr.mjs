// dev → main yayın zamanı gelince haber veren issue'yu açar, günceller ve kapatır
// (docs/devops.md → Yayın bildirimi). .github/workflows/yayin-pr.yml çalıştırır.
// PR açmaz: organizasyon ayarı Actions'ın PR açmasına izin vermiyor. Issue'daki
// bağlantı, başlığı ve açıklaması dolu PR sayfasını açar; PR'ı insan açar.
//
// Girdi (ortam değişkenleri): GH_TOKEN, GITHUB_REPOSITORY, THRESHOLD, ASSIGNEE,
// FORCE ("true": elle çalıştırma, sayı beklenmez), DRY_RUN ("true": yalnızca yazdırır).

import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const LABEL = "yayin";
const PR_TITLE = "chore: dev → main demo yayını";
const CHECKS = [
  "`dev`'deki son `ci` çalışması yeşil (Actions → ci → `dev` dalı)",
  "Bu yayındaki PR'ların ihtiyaç duyduğu migration'lar ortak Supabase'e uygulandı",
  "Test ortamında (`dev`) yayına giren ekranlar test hesabıyla elle denendi",
  "Yeni ortam değişkeni yok / varsa Vercel'de Production ortamına girildi",
];

/** Squash commits end with the PR number: "feat: ... (#176)". */
export function parsePullRequests(log) {
  return log
    .split("\n")
    .map((line) => /^(.*) \(#(\d+)\)$/.exec(line.trim()))
    .filter((match) => match !== null)
    .map((match) => ({ number: Number(match[2]), title: match[1] }));
}

/** The dev commit an issue was last updated for. Null: no marker. */
export function readDevSha(body) {
  return /<!-- yayin-dev:([0-9a-f]{40}) -->/.exec(body)?.[1] ?? null;
}

/**
 * `issues` is newest first. Closing the issue by hand means "not now": counting restarts
 * from the dev commit it was last updated for. After a release that commit is already in main.
 */
export function findIssues(issues) {
  const open = issues.find((issue) => issue.state === "OPEN") ?? null;
  const lastClosed = issues.find((issue) => issue.state === "CLOSED");
  return { open, countFrom: lastClosed ? readDevSha(lastClosed.body) : null };
}

export function decideAction({ hasOpen, pendingCount, newCount, threshold, force }) {
  if (pendingCount === 0) return hasOpen ? "close" : "wait";
  if (hasOpen) return "update";
  return force || newCount >= threshold ? "create" : "wait";
}

/** Only PR numbers: GitHub shows their titles itself, and the link stays short. */
export function renderPrBody(pullRequests) {
  return `<!-- Birleştirme yöntemi: merge commit (squash değil). Birleştirmeyi Tech Lead yapar. -->

## Bu yayına giren PR'lar
${pullRequests.map((pr) => `- #${pr.number}`).join("\n")}

## Kontroller
${CHECKS.map((check) => `- [ ] ${check}`).join("\n")}

## Migration'lar
<!-- Uygulanan divizyon-veri PR'larının bağlantıları. Yoksa "Yok" yaz. -->

## Geri alma notu
<!-- Bu yayına özel bir durum varsa yaz (docs/devops.md → Geri alma). Yoksa "Yok" yaz. -->

## Bilinen sorunlar
<!-- Bilerek yayına giren, sonraya kalan sorunlar. Yoksa "Yok" yaz. -->
`;
}

export function releaseUrl(repo, pullRequests) {
  const query = [
    "quick_pull=1",
    `title=${encodeURIComponent(PR_TITLE)}`,
    // Parantez ve kesme işareti Markdown bağlantısını bozmasın diye ayrıca kodlanır.
    `body=${encodeURIComponent(renderPrBody(pullRequests)).replace(/[()']/g, (char) => `%${char.charCodeAt(0).toString(16)}`)}`,
  ];
  return `https://github.com/${repo}/compare/main...dev?${query.join("&")}`;
}

export function renderIssue(repo, pullRequests, devSha) {
  return {
    title: `Yayın zamanı: ${pullRequests.length} PR birikti`,
    body: `### [Yayın PR'ını aç](${releaseUrl(repo, pullRequests)})

Bağlantı dolu bir PR sayfası açar; **Create pull request**'e bas. PR'ı Tech Lead değil DevOps açar, çünkü PR'ı açan kendi PR'ını onaylayamaz.

## Son yayından bu yana \`dev\`'e giren PR'lar
${pullRequests.map((pr) => `- #${pr.number} ${pr.title}`).join("\n")}

## PR'ı açmadan önce bak
${CHECKS.map((check) => `- ${check}`).join("\n")}

Bu issue otomatik güncellenir ve yayın \`main\`'e birleşince kapanır. Yayını şimdi istemiyorsan elle kapat; sayaç baştan başlar.

<!-- yayin-dev:${devSha} -->
`,
  };
}

function run(command, args, input) {
  return execFileSync(command, args, {
    encoding: "utf8",
    input,
    stdio: ["pipe", "pipe", "inherit"],
  }).trim();
}

function readPullRequests(...exclude) {
  return parsePullRequests(
    run("git", ["log", "--first-parent", "--format=%s", "origin/dev", "--not", "origin/main", ...exclude]),
  );
}

function main() {
  const { GITHUB_REPOSITORY: repo, ASSIGNEE: assignee } = process.env;
  const threshold = Number(process.env.THRESHOLD);
  const force = process.env.FORCE === "true";
  const dryRun = process.env.DRY_RUN === "true";
  if (!repo || !assignee || !Number.isInteger(threshold) || threshold < 1) {
    throw new Error("GITHUB_REPOSITORY, ASSIGNEE ve pozitif bir THRESHOLD gerekli.");
  }

  const issues = JSON.parse(
    run("gh", [
      "issue", "list", "--repo", repo, "--label", LABEL, "--state", "all",
      "--limit", "20", "--json", "number,state,body",
    ]),
  );
  const { open, countFrom } = findIssues(issues);
  const pending = readPullRequests();
  const fresh = countFrom ? readPullRequests(countFrom) : pending;
  const action = decideAction({
    hasOpen: open !== null,
    pendingCount: pending.length,
    newCount: fresh.length,
    threshold,
    force,
  });
  const issue = renderIssue(repo, pending, run("git", ["rev-parse", "origin/dev"]));

  console.log(`Yayın bekleyen PR: ${pending.length} · Sayılan: ${fresh.length} · Sınır: ${threshold} · Karar: ${action}`);
  if (dryRun) {
    console.log(`\n${issue.title}\n\n${issue.body}`);
    return;
  }

  if (action === "create") {
    run("gh", ["label", "create", LABEL, "--repo", repo, "--color", "0E8A16", "--description", "Yayın bildirimi (otomatik)", "--force"]);
    const url = run(
      "gh",
      ["issue", "create", "--repo", repo, "--title", issue.title, "--label", LABEL, "--assignee", assignee, "--body-file", "-"],
      issue.body,
    );
    console.log(`Issue açıldı: ${url}`);
  } else if (action === "update") {
    run("gh", ["issue", "edit", String(open.number), "--repo", repo, "--title", issue.title, "--body-file", "-"], issue.body);
    console.log(`#${open.number} güncellendi.`);
  } else if (action === "close") {
    run("gh", ["issue", "close", String(open.number), "--repo", repo, "--comment", "Yayın `main`'e birleşti."]);
    console.log(`#${open.number} kapatıldı.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}

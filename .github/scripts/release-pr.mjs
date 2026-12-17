// dev → main yayın PR'ını açar ve günceller (docs/devops.md → Otomatik yayın PR'ı).
// .github/workflows/yayin-pr.yml çalıştırır. Onay vermez, korumayı atlamaz:
// yalnızca PR'ı açar ve "onay gelince birleştir" (auto-merge) ayarını yapar.
//
// Girdi (ortam değişkenleri): GH_TOKEN, GITHUB_REPOSITORY, THRESHOLD,
// FORCE ("true": elle çalıştırma, sayı beklenmez), DRY_RUN ("true": yalnızca yazdırır).

import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const LIST_START = "<!-- yayin-listesi:basla -->";
const LIST_END = "<!-- yayin-listesi:bitir -->";
const TITLE = "chore: dev → main demo yayını";

/** Squash commits end with the PR number: "feat: ... (#176)". */
export function parsePullRequests(log) {
  return log
    .split("\n")
    .map((line) => /^(.*) \(#(\d+)\)$/.exec(line.trim()))
    .filter((match) => match !== null)
    .map((match) => ({ number: Number(match[2]), title: match[1] }));
}

/** `pulls` is newest first. PRs from forks are ignored: a fork can also have a "dev" branch. */
export function findReleases(pulls) {
  const own = pulls.filter((pull) => !pull.isCrossRepository);
  const open = own.find((pull) => pull.state === "OPEN") ?? null;
  // Closed without merging means "not now": counting restarts from that point.
  const rejected = open === null && own[0]?.state === "CLOSED" ? own[0] : null;
  return { open, rejected };
}

export function decideAction({ hasOpen, pendingCount, newCount, threshold, force }) {
  if (pendingCount === 0) return "wait";
  if (hasOpen) return "update";
  return force || newCount >= threshold ? "create" : "wait";
}

export function renderList(pullRequests) {
  return [
    LIST_START,
    `Son yayından bu yana \`dev\`'e giren ${pullRequests.length} PR:`,
    "",
    ...pullRequests.map((pr) => `- #${pr.number} ${pr.title}`),
    LIST_END,
  ].join("\n");
}

export function renderBody(pullRequests) {
  return `> Bu PR otomatik açıldı. **Onaylarsan ve zorunlu kontroller yeşilse kendiliğinden birleşir ve demoya çıkar.**
> Onaydan önce aşağıdaki kontrolleri tamamla. Yayını istemiyorsan PR'ı kapat.

## Bu yayına giren PR'lar
${renderList(pullRequests)}

## Kontroller
- [ ] Bu yayındaki PR'ların ihtiyaç duyduğu migration'lar ortak Supabase'e uygulandı
- [ ] Test ortamında (\`dev\`) yayına giren ekranlar test hesabıyla elle denendi
- [ ] Yeni ortam değişkeni yok / varsa Vercel'de Production ortamına girildi

## Migration'lar
Otomatik doldurulmaz; onaydan önce yaz. Yoksa "Yok".

## Geri alma notu
Genel yöntem: docs/devops.md → Geri alma.

## Bilinen sorunlar
Otomatik doldurulmaz; onaydan önce yaz. Yoksa "Yok".
`;
}

/** Replaces only the list, so ticked boxes and notes survive. Null: no list markers. */
export function replaceList(body, pullRequests) {
  const start = body.indexOf(LIST_START);
  const end = body.indexOf(LIST_END);
  if (start === -1 || end < start) return null;
  return body.slice(0, start) + renderList(pullRequests) + body.slice(end + LIST_END.length);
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

/** Without a required approval auto-merge would release on its own; refuse in that case. */
async function enableAutoMerge(repo, number) {
  let decision = "";
  for (let attempt = 0; attempt < 5 && decision === ""; attempt += 1) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 3000));
    decision = run("gh", [
      "pr", "view", String(number), "--repo", repo,
      "--json", "reviewDecision", "--jq", '.reviewDecision // ""',
    ]);
  }
  if (decision !== "REVIEW_REQUIRED") {
    throw new Error(`PR #${number} onay beklemiyor (durum: "${decision}"); otomatik birleştirme açılmadı.`);
  }
  run("gh", ["pr", "merge", String(number), "--repo", repo, "--auto", "--merge"]);
}

async function main() {
  const repo = process.env.GITHUB_REPOSITORY;
  const threshold = Number(process.env.THRESHOLD);
  const force = process.env.FORCE === "true";
  const dryRun = process.env.DRY_RUN === "true";
  if (!repo || !Number.isInteger(threshold) || threshold < 1) {
    throw new Error("GITHUB_REPOSITORY ve pozitif bir THRESHOLD gerekli.");
  }

  const pulls = JSON.parse(
    run("gh", [
      "pr", "list", "--repo", repo, "--base", "main", "--head", "dev", "--state", "all",
      "--limit", "50", "--json", "number,state,body,headRefOid,isCrossRepository",
    ]),
  );
  const { open, rejected } = findReleases(pulls);
  const pending = readPullRequests();
  const fresh = rejected ? readPullRequests(rejected.headRefOid) : pending;
  const action = decideAction({
    hasOpen: open !== null,
    pendingCount: pending.length,
    newCount: fresh.length,
    threshold,
    force,
  });

  console.log(`Yayın bekleyen PR: ${pending.length}`);
  if (rejected) console.log(`#${rejected.number} birleşmeden kapatıldı; ondan sonra giren PR: ${fresh.length}`);
  console.log(`Sınır: ${threshold} · Karar: ${action}`);

  if (dryRun) {
    if (action === "create") console.log(`\n${renderBody(pending)}`);
    return;
  }
  if (action === "wait") return;

  if (action === "update") {
    const body = replaceList(open.body, pending);
    if (body === null) {
      console.log(`#${open.number} elle açılmış, açıklamasına dokunulmadı.`);
    } else if (body !== open.body) {
      run("gh", ["pr", "edit", String(open.number), "--repo", repo, "--body-file", "-"], body);
      console.log(`#${open.number} listesi güncellendi.`);
    }
    // Turned off by hand means "hold"; only a manual run turns it on again.
    if (force) await enableAutoMerge(repo, open.number);
    return;
  }

  const url = run(
    "gh",
    ["pr", "create", "--repo", repo, "--base", "main", "--head", "dev", "--title", TITLE, "--body-file", "-"],
    renderBody(pending),
  );
  console.log(`Yayın PR'ı açıldı: ${url}`);
  await enableAutoMerge(repo, Number(url.split("/").pop()));
  console.log("Onay gelince ve kontroller yeşilse kendiliğinden birleşecek.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}

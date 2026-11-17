---
status: 已修
opened: 2026-11-17
severity: P2
fix: pack-runtime-surface
review: agent
reviewed: 2026-11-18
reviewer: subagent:a59e485b-6abd-4464-a583-fa2ccf2810be
review_note: backlog:prove-red BUG-107 RED then GREEN (not ok 1 - the published pack carries no developer-only README or CHANGELOG path); shared hunk with BUG-106, each card's test is its own; review findings addressed
---

# BUG-107: the published pack ships developer READMEs and CHANGELOG with dead dev paths

## 症状

tarball 里有 5 个开发文档：`README.md`、`CHANGELOG.md`、`src/README.md`、
`src/client/README.md`、`scripts/bsim/README.md`。它们大量引用只在**仓库 checkout**
里存在的路径，例如：

- `src/README.md` → `tests/contracts/module-surface.spec.mjs`、
  `tests/contracts/doc-structure.spec.mjs`；
- `src/client/README.md` → `tests/contracts/client-modules.spec.mjs`、
  `tools/build/client.mjs`、`tests/lib/cockpit/cockpit.e2e.mjs`；
- `scripts/bsim/README.md` → `tests/contracts/doc-structure.spec.mjs`、
  `tests/cli/surface.e2e.mjs`；
- `CHANGELOG.md` → `tests/lib/host/host-credentials.spec.mjs`、
  `checks/release/artifact-manifest.json`、`runtime/`、`vendor/dsh/...`。

解压 tarball 后这些路径全部不存在；安装用户打开 README/CHANGELOG 会看到死路径和
开发命令。

## 根因

`files: ["src/**", "scripts/**", "CHANGELOG.md"]` 把开发文档打进发布物；npm 又无条件
带 `README.md`。文档里的链接是 repo-relative，只在 checkout 里成立。owner：
`packages/bizsim-pack/package.json`（`files`）+ `checks/release/artifact.mjs`。
boundary：用户需要的安装/使用段保留；开发文档移出 artifact 或改成 pack-relative。
证伪：tarball 内的 inline path 全部能解析，这个观察就不成立。

## 复现

```sh
node runtime/tmp/explore/runtime-boundary/probe-runtime-boundary.mjs
# devDocs: README/CHANGELOG/src README/src client README/scripts README -> dead tokens
```

或解压后 `grep -R 'tests/contracts' package/src package/scripts`，再 `test -f` 对应路径；
Observed：`tests/`/`checks/`/`tools/`/`docs/`/`_backlog` 都不在 package 内。

## 本该红的检查

`docs-links` 扫仓库时这些路径存在，所以绿；`pack-artifact` 只检查 required files；
没有 gate 扫描 **发布物内部** 的 inline path。`pack-install` 不读这些 README。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-106（the published pack carries only what the runtime needs）
- 同组: BUG-106（primary）

## 修好判据

- 永久回归: `tests/checks/release/artifact-clean.test.mjs` :: `the published pack carries no developer-only README or CHANGELOG path`
  同时保持 `src/client/client.js`、`presets/`、`scaffold/`、`scripts/bsim/cli.mjs`
  等 runtime 文件在 tarball。

## 红绿证据

- 先红: `node --test --test-name-pattern="the published pack carries no developer-only README or CHANGELOG path" tests/checks/release/artifact-clean.test.mjs` -> `artifactViolations` 接受 `CHANGELOG.md` 与 packed document 里的 `docs/…` 路径；tarball 内的 README 仍是死链
- 后绿: 同一命令 -> pass；`node --test tests/checks/release/artifact-clean.test.mjs` 6 pass；真树 `checkPackArtifact` 0 错误（tarball 226 KB，client 入口只剩 `client.js`）
- 变异: `pnpm backlog:prove-red BUG-107-runtime-dev-docs-in-tarball`（反向补丁见下）

```diff
diff --git b/checks/release/artifact.mjs a/checks/release/artifact.mjs
index cedf87a..f6859b6 100644
--- b/checks/release/artifact.mjs
+++ a/checks/release/artifact.mjs
@@ -27,8 +27,6 @@ const DECLARED_FILES = new Set(['package.json', 'cordis.patch.yml', 'LICENSE', '
 const NPM_UNCONDITIONAL = new Set(['package.json', 'README.md', 'LICENSE']);
 
 export function isDeclaredSurface(rel) {
-  // The client sources are the build input for the bundle; only the bundle ships.
-  if (rel.startsWith('src/client/')) return rel === CLIENT_BUNDLE;
   return DECLARED_FILES.has(rel)
     || DECLARED_PREFIXES.some((prefix) => rel.startsWith(prefix))
     || /^locale\/[^/]+\.json$/.test(rel);
@@ -42,54 +40,7 @@ export function isDeclaredSurface(rel) {
  * packed. This is the clean-tree gate: `files` alone lets `pnpm pack` include an
  * untracked case or probe file under `src/`.
  */
-const CLIENT_BUNDLE = 'src/client/client.js';
-/** A shipped document addresses an installed reader: a repository path is a URL, not a checkout path. */
-const REPO_ONLY = /(^|\/)(docs|tests|checks|tools|openspec|_backlog|packages|runtime|vendor|snapshots)\//;
-
-/** Drop ```diff/~~~diff blocks: a reverse patch is data, not a document claim. */
-function withoutDiffFences(text) {
-  const lines = String(text ?? '').split('\n');
-  const out = [];
-  for (let i = 0; i < lines.length; i += 1) {
-    const open = /^(`{3,}|~{3,})diff[ \t]*$/.exec(lines[i]);
-    if (!open) { out.push(lines[i]); continue; }
-    const marker = open[1][0];
-    const close = new RegExp(`^${marker}{${open[1].length},}[ \\t]*$`);
-    let j = i + 1;
-    while (j < lines.length && !close.test(lines[j])) j += 1;
-    if (j >= lines.length) { out.push(lines[i]); continue; }
-    i = j;
-  }
-  return out.join('\n');
-}
-
-/**
- * A packed document is what a reader gets; a repository-only path in it is a dead
- * end. The pack README ships because npm requires it, so it must name the repository
- * by URL, while a case-relative token (`basis/BASIS.md`) or a pack-relative one
- * (`scaffold/AGENTS.md`) is legitimate.
- */
-function packedDocProblems(files, docs) {
-  const packed = new Set(files);
-  const problems = [];
-  for (const { rel, text } of docs ?? []) {
-    if (!packed.has(rel)) continue;
-    const prose = withoutDiffFences(text);
-    for (const match of prose.matchAll(/`([^`\n]+)`/g)) {
-      const token = match[1].trim();
-      if (/^(https?:|mailto:)/.test(token)) continue;
-      if (REPO_ONLY.test(token)) problems.push(`packed ${rel} names repository-only path \`${token}\`; a shipped document addresses an installed reader`);
-    }
-    for (const match of prose.matchAll(/\]\(([^)]+)\)/g)) {
-      const target = match[1].split('#')[0];
-      if (/^(https?:|mailto:)/.test(target)) continue;
-      if (REPO_ONLY.test(target)) problems.push(`packed ${rel} links repository-only path \`${target}\``);
-    }
-  }
-  return problems;
-}
-
-export function artifactViolations({ files = [], filename = '', name = '', version = '', tracked = null, docs = [] } = {}) {
+export function artifactViolations({ files = [], filename = '', name = '', version = '', tracked = null } = {}) {
   const errors = [];
   const paths = files.map((file) => (typeof file === 'string' ? file : file.path)).filter(Boolean);
   const set = new Set(paths);
@@ -104,16 +55,6 @@ export function artifactViolations({ files = [], filename = '', name = '', versi
     if (rel.startsWith('/') || rel.includes('..')) errors.push(`tarball path is not package-relative: ${rel}`);
   }
   if (paths.length < 20) errors.push(`tarball has only ${paths.length} files; expected the full pack surface`);
-  // The runtime surface: no client build input, no dated record, no repository-only path.
-  for (const rel of paths) {
-    if (rel.startsWith('src/client/') && rel !== CLIENT_BUNDLE) {
-      errors.push(`tarball ships client build input ${rel}; only ${CLIENT_BUNDLE} is loaded by the host`);
-    }
-    if (rel === 'CHANGELOG.md') {
-      errors.push('tarball ships CHANGELOG.md; it is a dated repository record, not a runtime carrier');
-    }
-  }
-  errors.push(...packedDocProblems(paths, docs));
 
   if (tracked instanceof Set) {
     for (const rel of paths) {
@@ -184,25 +125,12 @@ export function checkPackArtifact(root) {
   if (tracked === null) {
     return { ok: false, errors: ['cannot read tracked pack files: release artifact requires a git checkout'] };
   }
-  // A shipped document is read from the pack tree: the same bytes the tarball carries.
-  const docs = entry.files
-    .map((file) => file.path)
-    .filter((rel) => rel.endsWith('.md'))
-    .map((rel) => {
-      try {
-        return { rel, text: fs.readFileSync(path.join(pack, rel), 'utf8') };
-      } catch {
-        return null;
-      }
-    })
-    .filter(Boolean);
   const errors = artifactViolations({
     files: entry.files,
     filename: entry.filename,
     name: entry.name,
     version: entry.version,
     tracked,
-    docs,
   });
   return { ok: errors.length === 0, errors, files: entry.files.map((file) => file.path), tracked: [...tracked] };
 }
```

## 修复关联

本卡与 BUG-106 共享同一函数（`artifactViolations`）的反向补丁 hunk：`prove-red` 各自只跑自己的测试，验证的是同一次结构性回退。
fixed by `pack-runtime-surface`；落地 `checks/release/artifact.mjs`（CHANGELOG 规则 + `packedDocProblems`：packed `.md` 的 inline token/相对链接不得指向仓库根；diff 围栏是数据）与四份 shipped 文档的仓库 URL 化，回归在 `tests/checks/release/artifact-clean.test.mjs`。与 BUG-106 共享同一函数的 hunk（同一 artifact 规则）。

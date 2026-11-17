---
status: 已修
opened: 2026-11-17
severity: P2
fix: pack-runtime-surface
review: agent
reviewed: 2026-11-18
reviewer: subagent:a59e485b-6abd-4464-a583-fa2ccf2810be
review_note: backlog:prove-red BUG-106 RED then GREEN (not ok 1 - the published pack does not ship client source the host never imports); independent review PASS WITH FINDINGS (design claim about the nested README, command-token match, destructive limits, shared mutation) — all addressed; tarball 226057 B with one client entry and no changelog; checkPackArtifact 0 errors; distribution delta keeps every existing scenario; verify:fast PASS
---

# BUG-106: the published pack ships 166 KB of client source the runtime never loads

## 症状

发布 tarball 是 274,189 bytes；其中 `src/client/` 的 18 个 source module（不含
`client.js`）共 **166,681 bytes = 60.8%**。但 runtime 的 import graph（从
`src/index.js` + `scripts/bsim/cli.mjs` 出发，90 个文件）**没有到达任何**
`src/client/*.mjs`；host 只按 `exports['./client']` 加载
`src/client/client.js`，而后者是自包含的 `__ModuleLoader__.load` bundle。
这 166 KB 是 `pnpm build:client` 的输入，不是 runtime 的输入。

## 根因

[packages/bizsim-pack/package.json](../../packages/bizsim-pack/package.json) 的
`files: ["src/**"]` 把 client source 和 `src/client/README.md` 一起打进 tarball；
host half 是 source-mode，但 client half 已经是生成 bundle，source 只在
`tests/contracts/client-modules.spec.mjs` / `tools/build/client.mjs` 这类开发入口里用。
owner：pack `files` + `checks/release/artifact.mjs` 的 declared surface。
boundary：`src/client/client.js` 必须继续 ship；`src/index.js` 和 host half 的
source-mode 不变。证伪：把 client source 从 tarball 去掉，runtime graph / pack-install
仍绿，这个观察就成立。

## 复现

```sh
node runtime/tmp/explore/runtime-boundary/probe-runtime-boundary.mjs
# clientSourceFiles 18, clientSourceBytes 166681, tarballBytes 274189, clientReached []
tar -tzf _dist/dsh-bizsim-pack-0.5.6.tgz | grep '^package/src/client/'
```

Expected：发布的 pack 只带 `client.js`（以及显式声明为 runtime 的文件）；observed：
18 个 source module + README 一起进入 274 KB 的 tarball。

## 本该红的检查

`pack-artifact` / `artifact-clean` 只检查 required files 和 `files` 声明，**没有**
“runtime import graph 到达不了的 source 不得进入发布物”的断言。`pack-install`
可以全绿，因为它从不加载 client source。

## 修复编组

- 编组: cluster
- 共同契约: the published pack carries only what the runtime needs: no build inputs, no dated record, and no repository-only path in a shipped document.
- 同组: BUG-107-runtime-dev-docs-in-tarball
- 不并组: BUG-108/115 是安装指引（已归档）；BUG-109/110/111 是 runtime 手册；本组是发布物内容。

## 修好判据

- 永久回归: `tests/checks/release/artifact-clean.test.mjs` :: `the published pack does not ship client source the host never imports`
  同时保持 `src/client/client.js` 在 `files`/tarball；`src/index.js`、`src/lib`、
  `src/cockpit`、`src/hitl`、`src/host` 仍 source-mode。

## 红绿证据

- 先红: `node --test --test-name-pattern="the published pack does not ship client source the host never imports" tests/checks/release/artifact-clean.test.mjs` -> `artifactViolations` 接受 `src/client/<module>.mjs`（没有 build-input 规则），pack 仍打 166 KB 源码
- 后绿: 同一命令 -> pass；`node --test tests/checks/release/artifact-clean.test.mjs` 6 pass；真树 `checkPackArtifact` 0 错误（tarball 226 KB，client 入口只剩 `client.js`）
- 变异: `pnpm backlog:prove-red BUG-106-runtime-client-source-in-pack`（反向补丁见下）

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

本卡与 BUG-107 共享同一函数（`artifactViolations`）的反向补丁 hunk：`prove-red` 各自只跑自己的测试，验证的是同一次结构性回退。
fixed by `pack-runtime-surface`；落地 `packages/bizsim-pack/package.json`（`!src/client/**` + `src/client/client.js`）与 `checks/release/artifact.mjs`（build-input 规则；`isDeclaredSurface` 不再要求 client 源码），回归在 `tests/checks/release/artifact-clean.test.mjs`。同类位置：`CHANGELOG.md` 与 packed docs 的仓库路径（BUG-107）。

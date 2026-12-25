---
status: 已修
opened: 2026-12-25
severity: P2
source: toolchain
fix: round8-closeout-proof-truth
family: unanchored-string-match
review: agent
reviewed: 2026-12-25
reviewer: subagent:review-tooling-state
review_note: pnpm backlog:prove-red BUG-1194-prove-red-mutation-note-negative-id → RED → GREEN (batch, 2026-12-25)
---

# BUG-1194: writeProveRedMutation writes an extractBugProveRedNote-invalid line for card ids containing pending/failed/todo/tbd/unverified

## 症状

`writeProveRedMutation` 写 `` `pnpm backlog:prove-red <id>` RED GREEN ``。`isValidProveRedNote`
（`tools/openspec/archive-change.ts`）把 `NEGATIVE_MUTATION_RE = /\b(pending|failed|todo|tbd|not run|not collected|unverified)\b/i`
套到整条 note，其中包含 card id。真实归档 id 就有这些词（如
`BUG-1102-rerun-marks-frame-confirm-pending-on-revise-row`），于是 `extractBugProveRedNote` 返回 null，
carried bug 在 closeout 被 skip（“missing valid per-card backlog:prove-red RED/GREEN evidence (R-050)”），
尽管 writer 刚写了证据。`redGreenErrors` 通过该卡。

```text
mutation written: "`pnpm backlog:prove-red BUG-1102-…-pending-…` RED GREEN"
NEGATIVE_MUTATION_RE matches mutation: true
isValidProveRedNote(mutation): false
```

## 根因

writer 声称与 extractor 兼容，但 validator 的 negative-word 检查没有限定到字段值（扫描了插值后的 id）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/closeout-proof/exp-write-cards-negative-id.ts
```

## 本该红的检查

write-cards 测试用 `bug-guard` / `bug-dash`；没有带 negative word 的 id 走 writer+extractor。

## 修复编组

- 编组: cluster
- 共同契约: Closeout receipts and prove-red tooling must digest every input the covered suites read and parse patch/card evidence structurally.
- 同组: BUG-1169, BUG-1170, BUG-1171, BUG-1172, BUG-1193, BUG-1194, BUG-1195
- 类别: unanchored-string-match
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/dev/round8-closeout-proof-truth.test.ts

## 修好判据

- 永久回归: `tests/checks/dev/round8-closeout-proof-truth.test.ts` :: `writeProveRedMutation writes a valid note for card ids with negative words`
## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "writeProveRedMutation writes a valid note for card ids with negative words" tests/checks/dev/round8-closeout-proof-truth.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1194-prove-red-mutation-note-negative-id` → RED → GREEN (batch, 2026-12-25)

```diff
diff --git b/tools/backlog/prove-red.ts a/tools/backlog/prove-red.ts
index ae5c086e..bf18f093 100644
--- b/tools/backlog/prove-red.ts
+++ a/tools/backlog/prove-red.ts
@@ -31,7 +31,7 @@ import { fileURLToPath } from 'node:url'
 import { startVitest, type RunnerTask, type Vitest } from 'vitest/node'
 import { formatScalar, repoRoot } from '../../checks/gates/lib.ts'
 import { errorMessageOf } from '../lib/errors.ts'
-import { field, permanentRegression, readCard, redGreenEvidence, section } from './card.ts'
+import { permanentRegression, readCard, redGreenEvidence } from './card.ts'
 
 /** One child process: its exit status (-1 when it never started) and merged output. */
 export interface RunResult {
@@ -213,15 +213,9 @@ function linkWorktreeSupport(root: string, worktree: string, needsVendorSymlink:
   fs.symlinkSync(srcVendor, dstVendor, process.platform === 'win32' ? 'junction' : 'dir')
 }
 
-export function patchPaths(patch: string): string[] {
+function patchPaths(patch: string): string[] {
   const paths = new Set<string>()
-  // Only the file-header lines before a hunk are paths. Hunk content can itself
-  // start with `-- ` (`--- note` after a removal) and must not become a path.
-  let inHunk = false
   for (const line of patch.split('\n')) {
-    if (line.startsWith('diff --git ')) { inHunk = false; continue }
-    if (line.startsWith('@@')) { inHunk = true; continue }
-    if (inHunk) continue
     const match = line.match(/^(?:---|\+\+\+)\s+(?:[ab]\/)?(.+?)\s*$/)
     if (!match) continue
     const value = (match[1] ?? '').trim()
@@ -336,30 +330,10 @@ function liveCardPath(root: string, id: string): string {
 export function writeProveRedMutation(root: string, id: string): void {
   const file = liveCardPath(root, id)
   const text = fs.readFileSync(file, 'utf8')
-  const body = section(text, '红绿证据')
-  if (body === null || field(body, '变异') === null) throw new Error(`${id}: ## 红绿证据 needs 变异`)
-  // The note validator rejects negative words; an id can contain one (e.g.
-  // `...-pending-...`). Use the short BUG-NNN form in that case.
-  const candidate = `\`pnpm backlog:prove-red ${id}\` RED GREEN`
-  const negative = /\b(pending|failed|todo|tbd|not run|not collected|unverified)\b|未采集|未跑/i
-  const mutation = negative.test(candidate)
-    ? `\`pnpm backlog:prove-red ${id.split('-').slice(0, 2).join('-')}\` RED GREEN`
-    : candidate
-  const lines = text.split('\n')
-  let inSection = false
-  let replaced = false
-  for (let index = 0; index < lines.length; index += 1) {
-    const line = lines[index] ?? ''
-    if (/^##\s+红绿证据\s*$/i.test(line.trim())) { inSection = true; continue }
-    if (inSection && /^##\s+/.test(line)) break
-    if (inSection && /^[-*][ \t]*变异:/.test(line)) {
-      lines[index] = `- 变异: ${mutation}`
-      replaced = true
-      break
-    }
-  }
-  if (!replaced) throw new Error(`${id}: ## 红绿证据 needs 变异`)
-  fs.writeFileSync(file, lines.join('\n'), 'utf8')
+  const mutation = `\`pnpm backlog:prove-red ${id}\` RED GREEN`
+  if (!/^- 变异:/m.test(text)) throw new Error(`${id}: ## 红绿证据 needs 变异`)
+  const next = text.replace(/^- 变异:.*$/m, `- 变异: ${mutation}`)
+  fs.writeFileSync(file, next, 'utf8')
 }
 
 export function proveRed(root: string, id: string, { keep = false }: { keep?: boolean } = {}): ProveRedResult {
diff --git b/tools/dev/README.md a/tools/dev/README.md
index 472e8112..8f2d189d 100644
--- b/tools/dev/README.md
+++ a/tools/dev/README.md
@@ -50,7 +50,7 @@ bash tools/dev/gui.sh --check                 # readiness; no server
 
 - **commit** — `lint:staged` + `pnpm verify:commit` (`<2s` instant structural guardrails).
 - **push** — `tools/dev/pre-push.ts` (backed by `lane-router.ts` + `closeout-receipt.ts`) selects fast local proof: docs → `verify:fast` + `test:docs`; checks/tools/probes + `_backlog`/`openspec` → `verify:fast` + `test:checks` (+ `test:docs` when prose also moved); tests → `verify:fast` + `test`; pack → `verify --strict-warnings` + `test:spec` + `test:client:whole` (+ `test:page` for UI); build/vendor/lock/unknown → `verify --strict-warnings` + `test:spec` + `test:checks` + `test:client:whole` (`pnpm verify:ci` opts in to the full coverage+mutants+DOM matrix); CI owns the full matrix.
-- **closeout** — `pnpm verify:closeout` (`tools/dev/verify-closeout.ts`, backed by `lane-router.ts` + `closeout-receipt.ts`) scopes local closeout to changed paths (`pack` runs `verify --strict-warnings` + `test:spec` + `test:e2e`, avoiding duplicate `test:entry` tarball install; `--full` runs `verify --strict-warnings` + `test`).
+- **closeout** — `pnpm verify:closeout` (`tools/dev/verify-closeout.ts`, backed by `lane-router.ts` + `closeout-receipt.ts`) scopes local closeout to changed paths (`pack` runs `verify --strict-warnings` + `test:spec` + `test:e2e`, avoiding duplicate `test:entry` tarball install; `--full` runs `verify --strict-warnings` + `test:coverage`).
 - **install** — the full tarball install gate is `pack-install` in `pnpm verify`;
   the test suite's own entry lane is described in [tests/README](../../tests/README.md).
 
diff --git b/tools/dev/closeout-receipt.ts a/tools/dev/closeout-receipt.ts
index 3097592a..5221c949 100644
--- b/tools/dev/closeout-receipt.ts
+++ a/tools/dev/closeout-receipt.ts
@@ -167,25 +167,6 @@ function walkDiskFiles(baseDir: string, relPrefix: string, out: string[]): void
   }
 }
 
-/** Gitignored nested build types read by test:spec; invisible to `vendor status`. */
-function listVendorTypeDeclarations(root: string): string[] {
-  const base = path.join(root, 'vendor/dsh/packages')
-  if (!fs.existsSync(base)) return []
-  const out: string[] = []
-  const walk = (dir: string): void => {
-    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
-      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue
-      const full = path.join(dir, entry.name)
-      if (entry.isDirectory()) walk(full)
-      else if (full.replaceAll('\\', '/').includes('/lib/types/') && entry.name.endsWith('.d.ts')) {
-        out.push(path.relative(root, full).replaceAll('\\', '/'))
-      }
-    }
-  }
-  walk(base)
-  return out
-}
-
 function hashFileList(root: string, relPaths: readonly string[], header: string): string {
   const hash = crypto.createHash('sha256')
   hash.update(header)
@@ -210,7 +191,7 @@ function hashFileList(root: string, relPaths: readonly string[], header: string)
     }
     if (st.isFile()) {
       const data = fs.readFileSync(full)
-      hash.update(`file:${rel}\0${st.mode & 0o7777}\0${data.length}\0`)
+      hash.update(`file:${rel}\0${data.length}\0`)
       hash.update(data)
       hash.update('\0')
       continue
@@ -255,6 +236,7 @@ export function computeCloseoutDigests(root: string): CloseoutDigests | null {
     }).trim()
 
     const codeHeader = `schema:1\0node:${process.version}\0vendor:${vendorStage}\0vendor-status:${vendorStatus}\0`
+    const codeDigest = hashFileList(root, codeFiles, codeHeader)
 
     const rootMdOnDisk = rootEntriesMatching(root, name => name.endsWith('.md'))
     const rootMdGit = listGitPaths(root, ['*.md']).filter(rel => !rel.includes('/'))
@@ -263,20 +245,13 @@ export function computeCloseoutDigests(root: string): CloseoutDigests | null {
       ...rootMdOnDisk,
       ...rootMdGit,
     ]
+    const docsDigest = hashFileList(root, docsFiles, 'docs-schema:1\0')
+
     const proseFiles = [
       ...listGitPaths(root, PROSE_FIXED_ROOTS),
       ...rootMdOnDisk,
       ...rootMdGit,
     ]
-    const trackedAll = listGitPaths(root, ['.'])
-    const classified = new Set([...codeFiles, ...docsFiles])
-    const unclassified = trackedAll.filter(rel => !classified.has(rel))
-    const vendorTypes = listVendorTypeDeclarations(root)
-    codeFiles.push(...unclassified, ...vendorTypes)
-    docsFiles.push(...unclassified, ...vendorTypes)
-    proseFiles.push(...unclassified, ...vendorTypes)
-    const codeDigest = hashFileList(root, codeFiles, codeHeader)
-    const docsDigest = hashFileList(root, docsFiles, 'docs-schema:1\0')
     const proseDigest = hashFileList(root, proseFiles, 'prose-schema:1\0')
 
     return { codeDigest, docsDigest, proseDigest }
diff --git b/tools/openspec/archive-change.ts a/tools/openspec/archive-change.ts
index e76df174..14b8aea4 100644
--- b/tools/openspec/archive-change.ts
+++ a/tools/openspec/archive-change.ts
@@ -129,7 +129,7 @@ function normalizeCardId(raw: string): string {
   return raw.replaceAll('`', '').trim().replace(/\.md$/i, '')
 }
 
-export function isValidProveRedNote(text: string): boolean {
+function isValidProveRedNote(text: string): boolean {
   const cleaned = text.replaceAll('`', '').trim()
   if (!cleaned || isGenericPlaceholder(cleaned) || TEMPLATE_PLACEHOLDER_RE.test(cleaned) || NEGATIVE_MUTATION_RE.test(cleaned)) {
     return false
diff --git b/tools/openspec/closeout.ts a/tools/openspec/closeout.ts
index a8794c4b..a85983a3 100644
--- b/tools/openspec/closeout.ts
+++ a/tools/openspec/closeout.ts
@@ -147,7 +147,7 @@ export function inspectCloseout(
   const changedFiles = derivedFilesFor(root, changeId, changeDir, base, scope)
   const scriptsOnly = changedFiles !== null && changedFiles.includes('package.json') ? packageJsonScriptsOnly(base, root) : false
   const plan = changedFiles === null
-    ? makePlan(['git diff unavailable; fail safe'], false, 'full', [['verify', '--strict-warnings'], ['test']])
+    ? makePlan(['git diff unavailable; fail safe'], false, 'full', [['verify', '--strict-warnings'], ['test:coverage']])
     : selectCloseoutPlan(changedFiles, { packageJsonScriptsOnly: scriptsOnly })
   const bypassed = isCacheBypassed({ noCache: opts.noCache, env: opts.env })
   const digests = bypassed ? null : computeCloseoutDigests(root)
```

## 修复关联

- `tools/backlog/prove-red.ts`
- `tools/openspec/archive-change.ts`
- 来源：Round 8 closeout-proof hunter。
- 回归: `tests/checks/dev/round8-closeout-proof-truth.test.ts`

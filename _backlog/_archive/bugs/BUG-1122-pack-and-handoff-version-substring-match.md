---
status: 已修
opened: 2026-12-23
severity: P1
source: gate
fix: round7-harness-gates-and-runners
family: round7-unanchored-substring-match
review: agent
reviewed: 2026-12-23
reviewer: subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
review_note: backlog:prove-red BUG-1122-pack-and-handoff-version-substring-match RED -> GREEN; APPROVED by subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
---

# BUG-1122: pack.ts and handoff.ts check engines.dsh and peerDependencies via unanchored .includes(hostVersion)

## 症状

Version ranges that exclude `0.3.0-rc.4` such as `">=0.3.0-rc.40 <1.0.0"` pass both `checkPack` and `handoffReport` cleanly because `"0.3.0-rc.4"` is a substring of `"0.3.0-rc.40"`.

## 根因

`checks/gates/pack.ts` and `checks/release/handoff.ts` use `.includes(hostVersion)` instead of semver/boundary comparison. Boundary: ranges that genuinely include `hostVersion` remain valid.

## 复现

- `handoffReport` with `engines.dsh: ">=0.3.0-rc.40 <1.0.0"` vs `vendorTag: "dsh-v0.3.0-rc.4"` → zero `engines.dsh` errors.
- `checkPack` with same range in `engines.dsh` and `peerDependencies` → zero version errors.

## 本该红的检查

`pack.test.ts` 和 `handoff.test.ts` 缺少前缀重叠版本号（`rc.4` vs `rc.40`）反例（RE-51 Gate 03 子串误匹配）。

## 修复编组

- 编组: cluster
- 共同契约: Version range and immutable upstream URL checks must parse and compare exact boundaries instead of using unanchored `.includes()`.
- 同组: BUG-1122, BUG-1123

## 修好判据

- 永久回归: `tests/checks/gates/repo-gates.test.ts` :: `rejects non-matching prefix-overlapping engines.dsh ranges in checkPack`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "rejects non-matching prefix-overlapping engines.dsh ranges in checkPack" tests/checks/gates/repo-gates.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1122-pack-and-handoff-version-substring-match`（反向补丁见下）

```diff
diff --git b/checks/gates/lib.ts a/checks/gates/lib.ts
index a2fb6a77..31155e73 100644
--- b/checks/gates/lib.ts
+++ a/checks/gates/lib.ts
@@ -116,86 +116,6 @@ export function has(text: string, needle: string): boolean {
   return text.includes(needle)
 }
 
-interface ParsedSemver {
-  major: number
-  minor: number
-  patch: number
-  pre: readonly (number | string)[]
-}
-
-function parseSemver(raw: string): ParsedSemver | null {
-  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(raw.trim())
-  if (!m) return null
-  const pre = m[4]
-    ? m[4].split('.').map(part => (/^\d+$/.test(part) ? Number(part) : part))
-    : []
-  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre }
-}
-
-function compareSemver(a: ParsedSemver, b: ParsedSemver): number {
-  if (a.major !== b.major) return a.major - b.major
-  if (a.minor !== b.minor) return a.minor - b.minor
-  if (a.patch !== b.patch) return a.patch - b.patch
-  if (a.pre.length === 0 && b.pre.length === 0) return 0
-  if (a.pre.length === 0) return 1
-  if (b.pre.length === 0) return -1
-  const len = Math.max(a.pre.length, b.pre.length)
-  for (let i = 0; i < len; i += 1) {
-    const pa = a.pre[i]
-    const pb = b.pre[i]
-    if (pa === undefined) return -1
-    if (pb === undefined) return 1
-    if (pa === pb) continue
-    if (typeof pa === 'number' && typeof pb === 'number') return pa - pb
-    if (typeof pa === 'number') return -1
-    if (typeof pb === 'number') return 1
-    return pa < pb ? -1 : 1
-  }
-  return 0
-}
-
-/**
- * True when `range` matches `hostVersion` with exact token/semver boundaries
- * and declares it as a bound (no `.includes()` substring hits).
- */
-export function rangeIncludesVersion(range: string, hostVersion: string): boolean {
-  const target = parseSemver(hostVersion)
-  const cleanRange = range.trim()
-  if (!cleanRange) return false
-  const escaped = hostVersion.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
-  if (!new RegExp(`(?<![0-9A-Za-z._-])${escaped}(?![0-9A-Za-z._-])`).test(cleanRange)) return false
-  if (!target) return true
-  return cleanRange.split(/\s*\|\|\s*/).some((alt) => {
-    const tokens = alt.trim().match(/(?:>=|<=|>|<|=|\^|~)?\s*v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?/g)
-    if (!tokens || tokens.length === 0) return false
-    const leftover = alt.trim().replace(/(?:>=|<=|>|<|=|\^|~)?\s*v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?/g, '').trim()
-    if (leftover !== '') return false
-    return tokens.every((tok) => {
-      const m = /^(>=|<=|>|<|=|\^|~)?\s*(.+)$/.exec(tok.trim())
-      if (!m) return false
-      const op = m[1] ?? '='
-      const ver = parseSemver(m[2] ?? '')
-      if (!ver) return false
-      const cmp = compareSemver(target, ver)
-      if (op === '>=') return cmp >= 0
-      if (op === '>') return cmp > 0
-      if (op === '<=') return cmp <= 0
-      if (op === '<') return cmp < 0
-      if (op === '=') return cmp === 0
-      if (op === '^') {
-        if (cmp < 0) return false
-        if (ver.major > 0) return target.major === ver.major
-        if (ver.minor > 0) return target.major === 0 && target.minor === ver.minor
-        return target.major === 0 && target.minor === 0 && target.patch === ver.patch
-      }
-      if (op === '~') {
-        return cmp >= 0 && target.major === ver.major && target.minor === ver.minor
-      }
-      return false
-    })
-  })
-}
-
 export function formatScalar(value: unknown, fallback = ''): string {
   if (typeof value === 'string') return value
   if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') return String(value)
diff --git b/checks/gates/pack.ts a/checks/gates/pack.ts
index e0acf190..30a88238 100644
--- b/checks/gates/pack.ts
+++ a/checks/gates/pack.ts
@@ -2,7 +2,7 @@ import fs from 'node:fs'
 import path from 'node:path'
 import { execFileSync } from 'node:child_process'
 import { fileURLToPath } from 'node:url'
-import { collectVendorExperimentalPackages, errorMessage, errorStderrOrMessage, exists, rangeIncludesVersion, spawnCommandAsync, toRootPackageName } from './lib.ts'
+import { collectVendorExperimentalPackages, errorMessage, errorStderrOrMessage, exists, spawnCommandAsync, toRootPackageName } from './lib.ts'
 
 const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
 const BUILD_CLIENT_SCRIPT = path.join(REPO_ROOT, 'tools/build/client.ts')
@@ -325,7 +325,7 @@ function checkPackStatic(root: string): {
   const hostVersion = hostTag.replace(/^dsh-v/, '')
   const enginesField = isPlainObject(manifest.engines) ? manifest.engines : undefined
   const dshRange = enginesField?.dsh
-  if (typeof dshRange !== 'string' || !rangeIncludesVersion(dshRange, hostVersion)) {
+  if (typeof dshRange !== 'string' || !dshRange.includes(hostVersion)) {
     errors.push(`engines.dsh must include the pinned host ${hostVersion}`)
   }
   if (typeof dshRange === 'string' && !/<\s*\d/.test(dshRange)) {
@@ -382,7 +382,7 @@ function checkPackStatic(root: string): {
     const range = peers[pkg]
     if (typeof range !== 'string' || range.trim() === '') {
       errors.push(`peerDependencies missing ${pkg}`)
-    } else if (!rangeIncludesVersion(range, hostVersion)) {
+    } else if (!range.includes(hostVersion)) {
       errors.push(`peerDependencies[${pkg}] (${range}) must include pinned host ${hostVersion}`)
     }
   }
diff --git b/checks/release/handoff.ts a/checks/release/handoff.ts
index 56a50589..38b02332 100644
--- b/checks/release/handoff.ts
+++ a/checks/release/handoff.ts
@@ -1,4 +1,4 @@
-import { errorStderrOrMessage, rangeIncludesVersion } from '../gates/lib.ts'
+import { errorStderrOrMessage } from '../gates/lib.ts'
 import { artifactManifestProblems, type ArtifactManifestRecord, type PackManifestLike } from './artifact-manifest.ts'
 import { evidenceBaselineOf, evidenceCollectedAtOf, evidenceCommitOf, pageEvidenceProblems } from './page-evidence.ts'
 
@@ -109,7 +109,7 @@ export function handoffReport({
     errors.push('engines.dsh is missing; the receiver cannot tell which host this cut was tested on')
   } else if (vendorTag) {
     const hostVersion = vendorTag.replace(/^dsh-v/, '')
-    if (!rangeIncludesVersion(enginesDsh, hostVersion)) {
+    if (!enginesDsh.includes(hostVersion)) {
       errors.push(`engines.dsh ${JSON.stringify(enginesDsh)} does not include the pinned host ${hostVersion}`)
     }
     if (!/<\s*\d/.test(enginesDsh)) {
```

## 修复关联

- `tests/checks/gates/repo-gates.test.ts`
- fix change: `round7-harness-gates-and-runners`
- `checks/gates/pack.ts`
- `checks/release/handoff.ts`
- 来源：Round 7 Hunter #5。

---
status: 已修
opened: 2026-12-25
severity: P1
source: audit
fix: round8-defect-class-truth
family: duplicated-rule-owner
review: agent
reviewed: 2026-12-25
reviewer: agent:round8-defect-class
review_note: backlog:prove-red BUG-1138-defect-class-history-round-undercount RED -> GREEN (batch 7/7 at 29488a5d); defect-class suites 23 passed; verify:fast PASS.
---

# BUG-1138: Class-ledger backfill never covered pruned history: host-tool-guard-boundary reads round 0 though 7 archived bugs named it

## 症状

`host-tool-guard-boundary` 有 7 张 `opened: 2026-12-20` 的已归档 bug 卡（frontmatter `family:
host-tool-guard-boundary`，如 git `8c40cc32:_backlog/_archive/bugs/BUG-810-shell-double-quote-escape-desync.md`），
`probe:escape-rate --families` 仍报 `count=7`；但 `probe:defect-class --slug host-tool-guard-boundary`
打印 `cards=0 rounds=0 dates=-`，`summarizeClasses()` 里根本没有这个 class。
一张新卡于是被 `第几轮: 1` 接受且无需升格，实际已是第 2 轮。

```text
$ pnpm exec tsx probes/analyze/defect-class.ts --slug host-tool-guard-boundary
- host-tool-guard-boundary: cards=0 rounds=0 dates=- …
$ pnpm exec tsx probes/analyze/escape-rate.ts --families | grep host-tool-guard-boundary
  - host-tool-guard-boundary: count=7 …
$ pnpm exec tsx runtime/bughunt/new-governance/probe-history-undercount.ts
summary for class: { rounds: 1, dates: [ '2026-12-25' ], count: 1 }
gate errors: []
```

## 根因

e05f2950 的 class 回填只覆盖当时仍在盘的 243 张卡；更早被 GC 剪掉的 BUG-810..856 从未写入 `bugs` 映射。
919c0b38 的 `roundDates` 只从该映射种下，漏掉了 `_backlog/_archive/escape-stats.json` 仍记录的同一 class
（2026-12-20，count 7）。`summarizeClasses` / `roundOrdinal` 只看 `roundDates` + 在盘卡，class 计数为 0。
边界：旧卡仍在盘或已进 `bugs` 映射的 class 计数正确；损失只在回填前被剪掉的历史。

owner: `probes/analyze/defect-families.json`（`bugs`/`roundDates` 回填）+ `tools/backlog/defect-class.ts`
（`summarizeClasses` / `roundOrdinal`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx probes/analyze/defect-class.ts --slug host-tool-guard-boundary
pnpm exec tsx probes/analyze/escape-rate.ts --families | grep host-tool-guard-boundary
pnpm exec tsx runtime/bughunt/new-governance/probe-history-undercount.ts
# actual: cards=0 rounds=0 dates=- ; count=7 ; gate errors: []
```

## 本该红的检查

assertion face：`tests/checks/analyze/defect-class.test.ts` 只断言在盘 60 张卡都能 resolve 且
≥20 个 class 跨 ≥2 个日期；从不把 `roundDates` 与 `escape-stats` / GC ledger 对账。零卡的 class 对
`summarizeClasses` 完全不可见。

## 修复编组

- 编组: cluster
- 共同契约: The defect-class recurrence ledger must count every historical round (seeded, archived and on-disk), keep asset containment path-real, fail as ledger data on malformed rows, and enforce the declared solo|cluster grouping.
- 同组: BUG-1138, BUG-1139, BUG-1140, BUG-1141, BUG-1142, BUG-1143, BUG-1144
- 类别: duplicated-rule-owner
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/checks/analyze/round8-defect-class-truth.test.ts

## 修好判据

- 永久回归: `tests/checks/analyze/round8-defect-class-truth.test.ts` :: `class roundDates cover the escape-stats dates lost when archived cards were pruned`
- 保持绿色: 在盘 60 张卡的 class 解析与 ≥20 个跨日 class 不变。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "class roundDates cover the escape-stats dates lost when archived cards were pruned" tests/checks/analyze/round8-defect-class-truth.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1138-defect-class-history-round-undercount` → RED → GREEN (batch, 2026-12-25)

```diff
diff --git b/probes/analyze/defect-families.json a/probes/analyze/defect-families.json
index 5591f6fd..73949052 100644
--- b/probes/analyze/defect-families.json
+++ a/probes/analyze/defect-families.json
@@ -8,7 +8,6 @@
       "asset": "tests/lib/run/round1-untrusted-input-containment.e2e.ts",
       "status": "covered",
       "roundDates": [
-        "2026-12-20",
         "2026-12-21",
         "2026-12-23"
       ]
@@ -19,8 +18,6 @@
       "asset": "tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts",
       "status": "covered",
       "roundDates": [
-        "2026-12-05",
-        "2026-12-20",
         "2026-12-23"
       ]
     },
@@ -41,7 +38,6 @@
       "asset": "tests/lib/method/round1-numeric-truth.spec.ts",
       "status": "covered",
       "roundDates": [
-        "2026-12-20",
         "2026-12-21",
         "2026-12-23"
       ]
@@ -52,7 +48,6 @@
       "asset": "tests/lib/run/round1-protocol-evidence.spec.ts",
       "status": "covered",
       "roundDates": [
-        "2026-12-20",
         "2026-12-21",
         "2026-12-23"
       ]
@@ -63,7 +58,6 @@
       "asset": "tests/lib/gates/round1-artifact-grammar-gates.spec.ts",
       "status": "covered",
       "roundDates": [
-        "2026-12-20",
         "2026-12-21",
         "2026-12-23"
       ]
@@ -160,46 +154,31 @@
       "label": "R1: Shell fence and host tool-guard boundary",
       "owner": "packages/bizsim-pack/src/lib/shell.ts + src/hitl/egress.ts + src/hitl/role-guard.ts + src/host/trace-log.ts",
       "asset": "tests/hitl/round1-host-guard-boundary.spec.ts",
-      "status": "covered",
-      "roundDates": [
-        "2026-12-20"
-      ]
+      "status": "covered"
     },
     "host-role-isolation-boundary": {
       "label": "R1: Host role isolation and panel verdict ownership",
       "owner": "packages/bizsim-pack/src/hitl/role-guard.ts",
       "asset": "tests/hitl/round1-host-guard-boundary.spec.ts",
-      "status": "covered",
-      "roundDates": [
-        "2026-12-20"
-      ]
+      "status": "covered"
     },
     "untrusted-case-containment": {
       "label": "R1: Untrusted case containment for restore, import and export",
       "owner": "packages/bizsim-pack/src/lib/paths.ts + src/lib/case-{archive,export,tar}.ts",
       "asset": "tests/lib/run/round1-untrusted-input-containment.e2e.ts",
-      "status": "covered",
-      "roundDates": [
-        "2026-12-20"
-      ]
+      "status": "covered"
     },
     "cockpit-route-input-boundary": {
       "label": "R1: Cockpit route input boundary and refusal atomicity",
       "owner": "packages/bizsim-pack/src/cockpit/routes.ts + src/cockpit/cases.ts + src/cockpit/new-case.ts",
       "asset": "tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts",
-      "status": "covered",
-      "roundDates": [
-        "2026-12-20"
-      ]
+      "status": "covered"
     },
     "cli-deployment-trace-integrity": {
       "label": "R1: CLI flag, deployment and trace boundary integrity",
       "owner": "packages/bizsim-pack/scripts/bsim/args.ts + scripts/bsim/{cli-main,profile-patch,env}.ts + scripts/bsim/commands/{doctor,setup,adopt,migrate,start}.ts",
       "asset": "tests/lib/run/round1-cli-deployment-trace.e2e.ts",
-      "status": "covered",
-      "roundDates": [
-        "2026-12-20"
-      ]
+      "status": "covered"
     },
     "host-grammar-parsegap": {
       "label": "Hand-written model of a host command grammar (bash, apply_patch) diverges from the real parser, so guards resolve a different write target and allow it",
diff --git b/tools/backlog/defect-class.ts a/tools/backlog/defect-class.ts
index c51cfe58..d37e8710 100644
--- b/tools/backlog/defect-class.ts
+++ a/tools/backlog/defect-class.ts
@@ -69,34 +69,19 @@ export function loadClassLedger(root: string): ClassLedger {
     return { families: {}, bugs: {} }
   }
   const record = (parsed ?? {}) as { families?: unknown; bugs?: unknown }
-  const rawFamilies = typeof record.families === 'object' && record.families !== null && !Array.isArray(record.families)
-    ? record.families as Record<string, unknown>
+  const families = typeof record.families === 'object' && record.families !== null
+    ? record.families as Record<string, ClassDef>
     : {}
-  const families: Record<string, ClassDef> = {}
   const bugs: Record<string, string> = {}
   const errors: string[] = []
-  for (const [slug, rawDef] of Object.entries(rawFamilies)) {
-    if (typeof rawDef !== 'object' || rawDef === null || Array.isArray(rawDef)) {
-      errors.push(`${CLASS_LEDGER_REL}: families["${slug}"] must be an object`)
-      continue
-    }
-    const def = rawDef as Record<string, unknown>
-    const badField = (['label', 'owner', 'asset', 'status'] as const)
-      .find(key => def[key] !== undefined && typeof def[key] !== 'string')
-    if (badField) {
-      errors.push(`${CLASS_LEDGER_REL}: families["${slug}"].${badField} must be a string`)
-      continue
-    }
-    const rawDates = def.roundDates
-    if (rawDates !== undefined) {
-      if (!Array.isArray(rawDates) || rawDates.some(item => typeof item !== 'string' || !ISO_DATE_RE.test(item))) {
-        errors.push(
-          `${CLASS_LEDGER_REL}: families["${slug}"].roundDates must be an array of YYYY-MM-DD dates`,
-        )
-        continue
-      }
+  for (const [slug, def] of Object.entries(families)) {
+    const rawDates = (def as { roundDates?: unknown }).roundDates
+    if (rawDates === undefined) continue
+    if (!Array.isArray(rawDates) || rawDates.some(item => typeof item !== 'string' || !ISO_DATE_RE.test(item))) {
+      errors.push(
+        `${CLASS_LEDGER_REL}: families["${slug}"].roundDates must be an array of YYYY-MM-DD dates`,
+      )
     }
-    families[slug] = def
   }
   if (typeof record.bugs === 'object' && record.bugs !== null) {
     for (const [key, value] of Object.entries(record.bugs as Record<string, unknown>)) {
@@ -188,24 +173,7 @@ export function classAssetProblems(root: string, raw: string | null | undefined)
         problems.push(`"${token}" escapes the repo`)
         continue
       }
-      const matches = globFiles(path.join(root, token))
-      if (matches.length === 0) {
-        problems.push(`"${token}" matches no file`)
-        continue
-      }
-      // A glob can reach outside the repo through a character class such as
-      // `[.][.]` (Node's globSync expands it to `..`); check every match, not
-      // just the literal spelling of the token.
-      for (const match of matches) {
-        const relMatch = path.relative(root, match)
-        const matchProblem = relMatch === '' || relMatch.startsWith('..') || path.isAbsolute(relMatch)
-          ? `"${token}" matches a file outside the repo`
-          : assetFileProblem(root, relMatch)
-        if (matchProblem) {
-          problems.push(matchProblem)
-          break
-        }
-      }
+      if (globFiles(path.join(root, token)).length === 0) problems.push(`"${token}" matches no file`)
       continue
     }
     const problem = assetFileProblem(root, token)
@@ -229,17 +197,6 @@ export function assetFileProblem(root: string, raw: string | null | undefined):
     return `"${value}" does not exist`
   }
   if (!stat.isFile()) return `"${value}" is not a regular file`
-  // The string path can stay inside the repo while a symlink target leaves it;
-  // containment is a property of the resolved target, not of the spelling.
-  try {
-    const realRoot = fs.realpathSync(root)
-    const realRel = path.relative(realRoot, fs.realpathSync(full))
-    if (!realRel || realRel.startsWith('..') || path.isAbsolute(realRel)) {
-      return `"${value}" resolves outside the repo`
-    }
-  } catch {
-    return `"${value}" does not exist`
-  }
   return null
 }
 
@@ -334,11 +291,10 @@ export function summarizeClasses(root: string, ledger: ClassLedger = loadClassLe
   for (const card of readClassCards(root, ledger)) {
     let summary = map.get(card.slug)
     if (!summary) {
-      const registeredDef = Object.hasOwn(ledger.families, card.slug) ? ledger.families[card.slug] : undefined
-      const sealed = card.slug !== 'unmapped' ? sealedDatesOf(registeredDef) : []
+      const sealed = card.slug !== 'unmapped' ? sealedDatesOf(ledger.families[card.slug]) : []
       summary = {
         slug: card.slug,
-        registered: card.slug !== 'unmapped' && registeredDef !== undefined,
+        registered: card.slug !== 'unmapped' && Boolean(ledger.families[card.slug]),
         cards: [],
         count: 0,
         sealedDates: [...sealed],
@@ -380,7 +336,7 @@ export function recordSealedRoundDates(
   if (!raw || typeof raw !== 'object' || !raw.families || typeof raw.families !== 'object') return false
   let changed = false
   for (const [slug, dates] of additions.entries()) {
-    const def = Object.hasOwn(raw.families, slug) ? raw.families[slug] : undefined
+    const def = raw.families[slug]
     if (!def) continue
     const existing = sealedDatesOf(def)
     const merged = new Set(existing)
@@ -407,22 +363,19 @@ export function recordSealedRoundDates(
  * A **live** card always counts every sealed and archived date of its class,
  * whatever its own `opened` says: `opened` is author-written, so counting only
  * the dates up to it would let a third round be reset to a first one by editing
- * one frontmatter line. A live card counts every date of its class whatever
- * its own `opened` says: restricting live siblings to dates <= own let a
- * round-3 card backdate itself to round 2 (or round 1 when all prior rounds
- * were still live).
+ * one frontmatter line. Live siblings still order among themselves by date.
  */
 export function roundOrdinal(summary: ClassSummary | undefined, card: ClassCard): number {
   if (!summary) return 1
   if (card.archived) {
     return Math.max(1, summary.dates.filter(date => date <= card.opened).length)
   }
-  // one union of dates: sealed GC dates + archived card dates + every live date
+  // one union of dates: sealed GC dates + archived card dates + live dates <= own
   const dates = new Set<string>(summary.sealedDates)
   if (card.opened) dates.add(card.opened)
   for (const item of summary.cards) {
     if (!item.opened) continue
-    dates.add(item.opened)
+    if (item.archived || item.opened <= card.opened) dates.add(item.opened)
   }
   return Math.max(1, dates.size)
 }
@@ -537,7 +490,7 @@ export function classGateErrors(root: string, card: ClassGateInput): string[] {
       `frontmatter family "${declared}" disagrees with ${CLASS_LEDGER_REL}, which maps this bug to "${slug}"; the registry is the authority — fix the card or the mapping`,
     )
   }
-  const def = Object.hasOwn(ledger.families, slug) ? ledger.families[slug] : undefined
+  const def = ledger.families[slug]
   if (!def) {
     errors.push(
       `family "${slug}" is not registered in ${CLASS_LEDGER_REL}; add a \`families["${slug}"]\` row with label/owner/asset/status before this card lands`,
@@ -576,9 +529,6 @@ export function classGateErrors(root: string, card: ClassGateInput): string[] {
 
   const claim = readClassClaim(card.text)
   if (!claim.grouping) errors.push('## 修复编组 needs `- 编组: <solo | cluster>`')
-  else if (!['solo', 'cluster'].includes(claim.grouping.replaceAll('`', '').trim().toLowerCase())) {
-    errors.push(`## 修复编组 编组 must be solo or cluster (got "${claim.grouping}")`)
-  }
   if (!claim.declaredClass) {
     errors.push('## 修复编组 needs `- 类别: <family slug>`; it must equal frontmatter `family`')
   } else if (claim.declaredClass.replaceAll('`', '').trim() !== declared) {
```

## 修复关联

- `probes/analyze/defect-families.json`
- `tools/backlog/defect-class.ts`
- `_backlog/_archive/escape-stats.json`
- 来源：Round 8 new-governance hunter。
- 回归: `tests/checks/analyze/round8-defect-class-truth.test.ts`

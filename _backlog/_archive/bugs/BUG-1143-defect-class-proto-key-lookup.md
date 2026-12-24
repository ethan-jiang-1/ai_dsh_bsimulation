---
status: 已修
opened: 2026-12-25
severity: P2
source: gate
fix: round8-defect-class-truth
family: prototype-key-lookup
review: agent
reviewed: 2026-12-25
reviewer: agent:round8-defect-class
review_note: pnpm backlog:prove-red BUG-1143-defect-class-proto-key-lookup → RED → GREEN (batch, 2026-12-25)
---

# BUG-1143: family constructor resolves to Object.prototype: probe says registered, escape-rate count becomes null

## 症状

一张 `family: constructor`（能通过 `CLASS_SLUG`）且 registry 没有该行的 live 卡，让
`summarizeClasses().get('constructor').registered === true`；`probe:defect-class --card` 打印
`registered=true` / “round 1: first round of this class”。gate 随后报的是 placeholder
label/owner/asset/status（继承自 `Object` 的函数没有这些字段），而不是 “not registered”。
escape-rate 中 `bucket.byFamily['constructor']` 是继承的 `Object` 函数，`existing.count += 1` → NaN，
报告 `"count": null`。

```text
$ pnpm exec tsx runtime/bughunt/new-governance/probe-proto.ts
summary.registered = true rounds = 1
gate errors = [ '… families["constructor"] has placeholder …', '… asset is empty …' ]
$ pnpm exec tsx runtime/bughunt/new-governance/probe-proto-escaperate.ts
[{ "family": "constructor", "label": "constructor", "count": null, … }]
```

## 根因

裸中括号查 plain object：`defect-class.ts` 的 `Boolean(ledger.families[card.slug])`，
`escape-rate.ts` 的 `bucket.byFamily[r.family]` / `familyDefs[family]`。`constructor` 是合法 class slug。
边界：普通 slug 不受影响；gate 仍 fail closed（placeholder errors），所以这是 probe/gate 分歧 + NaN 聚合。

owner: `tools/backlog/defect-class.ts` + `probes/analyze/escape-rate.ts`。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/new-governance/probe-proto.ts
pnpm exec tsx runtime/bughunt/new-governance/probe-proto-escaperate.ts
```

## 本该红的检查

assertion face：新测试从不使用 prototype-key slug；BUG-1093 修过 phase-gates/decisions 的同一模式，
但新的 defect-class reader 与 escape-rate bucket 没有。

## 修复编组

- 编组: cluster
- 共同契约: The defect-class recurrence ledger must count every historical round (seeded, archived and on-disk), keep asset containment path-real, fail as ledger data on malformed rows, and enforce the declared solo|cluster grouping.
- 同组: BUG-1138, BUG-1139, BUG-1140, BUG-1141, BUG-1142, BUG-1143, BUG-1144
- 类别: prototype-key-lookup
- 第几轮: 2
- 升格: input-space-matrix
- 升格资产: tests/checks/analyze/round8-defect-class-truth.test.ts

## 修好判据

- 永久回归: `tests/checks/analyze/round8-defect-class-truth.test.ts` :: `a prototype-key family slug is not reported as a registered class`
- 保持绿色: 正常 family 的注册与聚合不变。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a prototype-key family slug is not reported as a registered class" tests/checks/analyze/round8-defect-class-truth.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1143-defect-class-proto-key-lookup` → RED → GREEN (batch, 2026-12-25)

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

- `tools/backlog/defect-class.ts`
- `probes/analyze/escape-rate.ts`
- 来源：Round 8 new-governance hunter。
- 回归: `tests/checks/analyze/round8-defect-class-truth.test.ts`

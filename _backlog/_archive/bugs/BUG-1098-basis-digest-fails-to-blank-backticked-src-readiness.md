---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:3434cba0-db99-4c49-9e42-1dea8af9bf6e
review_note: pnpm backlog:prove-red BUG-1098-basis-digest-fails-to-blank-backticked-src-readiness -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1098: canonicalBasisText fails to blank readiness for backticked `SRC-1` rows, breaking digest invariance

## 症状

Flipping `readiness` from `reference_only` to `evidence_ready` on a row whose `source_id` is written as `` `SRC-1` `` changes `basisDigest(runDir)`, causing false basis-freeze breakage after review.

## 根因

`packages/bizsim-pack/src/lib/digest.ts` (`canonicalBasisText`) tests `/^SRC-\d+$/` against raw `cells[sourceIdIndex]` without stripping surrounding backticks (unlike `sources.ts`/`basis.ts`). Boundary: plain `SRC-1` rows stay invariant.

## 复现

Flip `readiness` on `` `SRC-1` `` vs `SRC-1`:
- Backticked `` `SRC-1` `` digest equal?: `false` (`83f440fa982d` vs `01cf2a886635`)
- Plain `SRC-1` digest equal?: `true`

## 本该红的检查

缺少带反引号 `source_id` 的 `basisDigest` 蜕变不变性测试。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `canonicalizes backticked source_id readiness when computing basisDigest`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "canonicalizes backticked source_id readiness when computing basisDigest" tests/lib/gates/round7-gates-and-unit.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1098-basis-digest-fails-to-blank-backticked-src-readiness` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/src/lib/digest.ts a/packages/bizsim-pack/src/lib/digest.ts
index 1e83aa82..f6c6f1d2 100644
--- b/packages/bizsim-pack/src/lib/digest.ts
+++ a/packages/bizsim-pack/src/lib/digest.ts
@@ -60,8 +60,7 @@ function canonicalBasisText(text: string, version = 1): string {
     const line = lines[i]
     if (line === undefined) continue
     const cells = splitRow(line)
-    const rawId = sourceIdIndex >= 0 ? (cells[sourceIdIndex] ?? '').trim() : ''
-    const id = rawId.replaceAll('`', '').trim()
+    const id = sourceIdIndex >= 0 ? (cells[sourceIdIndex] ?? '') : ''
     if (version >= 2 && readinessIndex >= 0 && /^SRC-\d+$/.test(id)) {
       cells[readinessIndex] = '<readiness>'
       lines[i] = `| ${cells.join(' | ')} |`
```

## 修复关联

- `packages/bizsim-pack/src/lib/digest.ts` (`canonicalBasisText`)
- 来源：Round 7 Hunter #3（RE-31 蜕变/规范化差分审计）。

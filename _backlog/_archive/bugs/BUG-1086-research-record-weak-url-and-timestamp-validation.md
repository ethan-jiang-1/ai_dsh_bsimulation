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
review_note: pnpm backlog:prove-red BUG-1086-research-record-weak-url-and-timestamp-validation -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1086: bsim research record accepts bare "https://" and "1" as valid ISO-8601 timestamp

## 症状

`bsim research record` writes corrupt provenance (`url: "https://"`, `retrieved_at: "1"`) into `results.json` / `sources.json` / `BASIS.md` with exit `0`.

## 根因

`packages/bizsim-pack/scripts/bsim/commands/research.ts` (`record.run`) validates URL with `/^https:\/\//` instead of `new URL()` + hostname/control-char checks, and validates timestamp with `!Number.isNaN(Date.parse(retrievedAt))` (V8 parses `"1"` as year 2001). Boundary: valid HTTPS URLs and strict ISO-8601 timestamps stay accepted.

## 复现

`cliMain(["research", "record", runA, "--url", "https://", "--sha256", "a".repeat(64), "--retrieved-at", "1", "--license", "MIT", "--freshness", "2026", "--quality", "high"])` → exit `0`, stored `url: "https://"`, `retrieved_at: "1"`.

## 本该红的检查

`research record` 测试缺少畸形 URL 与宽松 `Date.parse` 字符串反例。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/cli/round7-cli-truth.e2e.ts` :: `rejects bare https:// URL and invalid ISO-8601 timestamp in research record`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "rejects bare https:// URL and invalid ISO-8601 timestamp in research record" tests/cli/round7-cli-truth.e2e.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1086-research-record-weak-url-and-timestamp-validation` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/research.ts a/packages/bizsim-pack/scripts/bsim/commands/research.ts
index 0b260dd1..09262d1d 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/research.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/research.ts
@@ -124,20 +124,9 @@ const record = {
     const freshness = requireText(flags, 'freshness')
     const quality = requireText(flags, 'quality')
     const note = optionalText(flags, 'note', '')
-    let parsedUrl: URL
-    try {
-      parsedUrl = new URL(url)
-    } catch {
-      throw new Error('research URL must be a valid https URL')
-    }
-    if (parsedUrl.protocol !== 'https:' || !parsedUrl.hostname || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(url)) {
-      throw new Error('research URL must be a valid https URL')
-    }
+    if (!/^https:\/\//.test(url)) throw new Error('research URL must be https')
     if (!/^[a-f0-9]{64}$/.test(sha256)) throw new Error('--sha256 must be 64 lowercase hex')
-    const isoRe = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?$/
-    if (!isoRe.test(retrievedAt) || Number.isNaN(Date.parse(retrievedAt))) {
-      throw new Error('--retrieved-at must be an ISO-8601 timestamp')
-    }
+    if (Number.isNaN(Date.parse(retrievedAt))) throw new Error('--retrieved-at must be an ISO-8601 timestamp')
 
     const sourceId = withGuardedCaseLock(runDir, (state) => {
       const currentPlan = readPlan(runDir)
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/research.ts` (`record.run`)
- 来源：Round 7 Hunter #2。

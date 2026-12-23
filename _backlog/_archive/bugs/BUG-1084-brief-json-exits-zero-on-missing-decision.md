---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-cli-json-contract
review: agent
reviewed: 2026-12-23
reviewer: subagent:3434cba0-db99-4c49-9e42-1dea8af9bf6e
review_note: pnpm backlog:prove-red BUG-1084-brief-json-exits-zero-on-missing-decision -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1084: bsim brief <runDir> --json exits 0 on missing or invalid DECISION.json

## 症状

In read mode, `bsim brief <runDir> --json` returns exit `0` even when `assessment/DECISION.json` is missing (`errors: ["brief: missing assessment/DECISION.json"]`), whereas plain mode throws and exits `2`.

## 根因

`packages/bizsim-pack/scripts/bsim/commands/brief.ts` (`brief.run`) unconditionally returns `0` inside `if (flags.json)` before checking `!status.brief`. Boundary: valid `DECISION.json` continues returning `0` with identical JSON.

## 复现

Fresh run without `assessment/DECISION.json`:
- `brief.run({ positional: ["brief", runA], flags: { json: true } })` → exit `0`, `errors: ["brief: missing assessment/DECISION.json"]`
- `brief.run({ positional: ["brief", runA], flags: {} })` → throws (exit `2`).

## 本该红的检查

缺少 `bsim brief --json` 与普通模式的退出码一致性测试。

## 修复编组

- 编组: cluster
- 共同契约: CLI commands invoked with `--json` must preserve non-zero exit codes on failure and emit structured JSON on stdout rather than empty stdout.
- 同组: BUG-1084, BUG-1085

## 修好判据

- 永久回归: `tests/cli/round7-cli-truth.e2e.ts` :: `exits non-zero for bsim brief --json when DECISION.json is missing`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "exits non-zero for bsim brief --json when DECISION.json is missing" tests/cli/round7-cli-truth.e2e.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1084-brief-json-exits-zero-on-missing-decision` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/brief.ts a/packages/bizsim-pack/scripts/bsim/commands/brief.ts
index ff8735fd..99ae36a5 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/brief.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/brief.ts
@@ -30,7 +30,7 @@ export const brief = {
         digest: status.digest,
         errors: status.errors,
       }, null, 2)}\n`)
-      return status.brief && status.errors.length === 0 ? 0 : 2
+      return 0
     }
     if (!status.brief) throw new Error(status.errors.join('; ') || 'assessment/DECISION.json is missing')
     process.stdout.write(`${renderBriefText(status.brief, status.digest ?? briefDigest(runDir, status.brief))}\n`)
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/brief.ts` (`brief.run`)
- 来源：Round 7 Hunter #2。

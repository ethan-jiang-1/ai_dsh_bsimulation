---
status: 已修
opened: 2026-12-23
severity: P1
source: toolchain
fix: round6-harness-gates-and-runners
family: round6-static-gate-bypass
review: agent
reviewed: 2026-12-23
reviewer: subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
review_note: pnpm backlog:prove-red BUG-1056-baseline-guard-appended-oxlint-override -> RED (appended override escaped) / GREEN (tests/checks/gates/baseline-guard.test.ts :: baseline-guard rejects appended oxlint overrides that disable or downgrade rules); approved by subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
---

# BUG-1056: baseline-guard ignores appended Oxlint overrides past baseOverrides.length

## 症状

`checks/quality/baseline-guard.ts` (`baselineRelaxationProblems`) is supposed to block unidirectional relaxation of `checks/quality/lint-ruleset.baseline.json`. Appending a new override `{ files: '**/*.ts', rules: { 'no-unused-vars': 'off' } }` after the existing overrides returns `[]` from both `staticBaselineProblems` and `baselineRelaxationProblems`.

## 根因

`checkLintRulesetRelaxation()` iterates `for (let index = 0; index < baseOverrides.length; index += 1)` and never inspects entries appended at indices `>= baseOverrides.length`. Because later overrides take precedence in Oxlint, appending a catch-all override that disables or downgrades rules (and updating `lint-ruleset.baseline.json` to match `.oxlintrc.json`) passes both `lint-ruleset.ts` and `baseline-guard.ts` silently.

Boundary: tightening rules (adding `'error'` overrides for new scopes without disabling/downgrading existing rules) should remain distinguishable from relaxing overrides that set `'off'` or `'warn'`.

## 复现

Call `staticBaselineProblems(current)` and `baselineRelaxationProblems({ base, current })` from `checks/quality/baseline-guard.ts` with:
- `base`: `{ lintRuleset: { format: 1, overrides: [{ files: '**/*.ts', rules: { 'no-unused-vars': 'error' } }] } }`
- `current`: `{ lintRuleset: { format: 1, overrides: [{ files: '**/*.ts', rules: { 'no-unused-vars': 'error' } }, { files: '**/*.ts', rules: { 'no-unused-vars': 'off' } }] } }`

Observed output:
```text
staticBaselineProblems: []
baselineRelaxationProblems: []
```

Expected output: `baselineRelaxationProblems` reports a protected baseline relaxation error for the appended disabling override.

## 本该红的检查

检查面：基线防松弛门禁（边界条件）。`checkLintRulesetRelaxation` 仅按 `baseOverrides.length` 遍历已有索引，未检查新增 override 项。

## 修复编组

- 编组: cluster
- 共同契约: 静态门禁必须基于真实 AST/语义绑定判断违规，不能用脆弱正则或字面量白名单放行等价绕过形式。
- 同组: BUG-1049, BUG-1051, BUG-1052, BUG-1053, BUG-1054, BUG-1055, BUG-1056, BUG-1058, BUG-1059
- 不并组: BUG-1050, BUG-1057, BUG-1060; BUG-1061

## 修好判据

- 永久回归: tests/checks/gates/baseline-guard.test.ts :: baseline-guard rejects appended oxlint overrides that disable or downgrade rules
- 必须保持：无变化或仅收紧规则的基线比较保持通过。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/checks/gates/baseline-guard.test.ts :: baseline-guard rejects appended oxlint overrides that disable or downgrade rules` 失败（见 `prove-red --batch`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1056-baseline-guard-appended-oxlint-override`（反向补丁见下）。

```diff
diff --git b/checks/quality/baseline-guard.ts a/checks/quality/baseline-guard.ts
index d9dcae59..b474ca61 100644
--- b/checks/quality/baseline-guard.ts
+++ a/checks/quality/baseline-guard.ts
@@ -387,21 +387,6 @@ function checkLintRulesetRelaxation(baseRaw: unknown, currRaw: unknown, errors:
   for (let index = 0; index < baseOverrides.length; index += 1) {
     checkLintOverrideRelaxation(index, baseOverrides[index], currOverrides[index], errors)
   }
-  const errorRank = LINT_RULE_RANK.error ?? 2
-  for (let index = baseOverrides.length; index < currOverrides.length; index += 1) {
-    const added = currOverrides[index]
-    if (!isPlainRecord(added) || !isPlainRecord(added.rules)) continue
-    for (const rule of Object.keys(added.rules).sort()) {
-      const rawLevel = added.rules[rule]
-      const level = typeof rawLevel === 'string' ? rawLevel : ''
-      const rank = Object.hasOwn(LINT_RULE_RANK, level) ? LINT_RULE_RANK[level] : -1
-      if (rank < errorRank) {
-        errors.push(
-          `${BASELINE_PATHS.lintRuleset} (override[${index}]): appended override sets ${rule} to ${level || String(rawLevel)} (${RELAX_HINT})`,
-        )
-      }
-    }
-  }
 }
 
 /** Detect unidirectional relaxation across the active baseline JSON ledgers. */
```

## 修复关联

- `checks/quality/baseline-guard.ts`
- `checks/quality/lint-ruleset.ts`
- `checks/quality/lint-ruleset.baseline.json`

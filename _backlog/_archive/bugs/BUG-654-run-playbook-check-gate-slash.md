---
status: 已修
opened: 2026-12-09
severity: P1
fix: cockpit-route-contract-refusals
family: none
review: agent
reviewed: 2026-12-09
reviewer: subagent:audit-routes-api
review_note: backlog:prove-red BUG-654-run-playbook-check-gate-slash RED (x every bsim command printed in the run playbook executes); GREEN (tests/cli/commands-errors.spec.ts)
---

# BUG-654: The run-playbook's documented check --gate basis/sources is rejected as unknown


## 症状

The run-playbook's repair table tells the operator to run `bsim check --gate basis/sources` (`docs/distribution/run-playbook.md:133`); the CLI answers `bsim: unknown gate: basis/sources` / exit 2. `--gate basis` and `--gate sources` each work, so the documented recovery loop stops before writing an audit row.

Contract: `docs/distribution/run-playbook.md:133` — the `basis`/`sources` failure-repair row prescribes `bsim check --gate basis/sources`; the CLI's own usage lists the gates as separate names (`scripts/bsim/commands/check.ts:10-14`, `src/lib/check.ts:61`).

## 根因

The gate parser accepts one gate name per `--gate` (`src/lib/check.ts:191` throws `unknown gate` on the composite), while the doc writes the two gate names joined by `/`. Either the doc must name two invocations or the CLI must accept the documented composite. Boundary: single-name `--gate` and `--gate all|full` keep their behaviour. Falsifier: after the fix, the documented command must write an audit row and exit with the gates' verdict while the single-name forms are unchanged.

## 复现

```sh
source tools/dev/env.sh
node packages/bizsim-pack/scripts/bsim/cli.mjs check runtime/default-bsim-workspace/runs/case-rich --gate basis/sources; echo "exit=$?"
```
observed: `bsim: unknown gate: basis/sources` / exit 2. Expected: the documented plain-English repair step runs both gates (or the playbook names `--gate basis` and `--gate sources`); either way the command the doc prints must work.

## 本该红的检查

The doc-vs-CLI contract is asserted for install/launch commands (`readme-manual-commands.spec.ts`) but not for the playbook's repair table, so a printed command was never executed by a test.

## 修复编组

- 编组: solo
- 不并组: BUG-643..652 属于 cockpit 路由契约家族；本卡是 the documented playbook command runs 的独立契约。

## 修好判据

Every `bsim ...` command printed in `docs/distribution/run-playbook.md` executes as printed (the composite gate form either works or the row prints two working commands), and a doc test pins the repair-table commands. Boundary: `--gate all|full` and every single gate name are unchanged.
- 永久回归: `tests/cli/commands-errors.spec.ts` :: `every bsim command printed in the run playbook executes`

## 红绿证据

- 先红: 在反向补丁下 `pnpm exec vitest run --config vitest.config.ts -t "every bsim command printed in the run playbook executes" tests/contracts/readme-manual-commands.spec.ts` 失败（见下 diff）
- 后绿: 同一命令在当前树通过（`pnpm test:spec` 已跑）
- 变异: `pnpm backlog:prove-red BUG-654`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/check.ts a/packages/bizsim-pack/src/lib/check.ts
index b9836609..778701a6 100644
--- b/packages/bizsim-pack/src/lib/check.ts
+++ a/packages/bizsim-pack/src/lib/check.ts
@@ -198,20 +198,6 @@ export function runGate(runDir: string, gate: string): RunGateResult {
       legacy: result.parts.filter(part => part.legacy).map(part => part.name),
     }
   }
-  // A documented composite (`basis/sources`, and the comma form) runs every
-  // named gate in order, so the playbook's repair row is executable as printed.
-  const composite = gate.split(/[/,+]/).map(part => part.trim()).filter(Boolean)
-  if (composite.length > 1) {
-    for (const name of composite) {
-      if (!CHECKS[name]) throw new Error(`unknown gate: ${gate}`)
-    }
-    const result = evaluate(runDir, composite, version)
-    return {
-      gate,
-      ...result,
-      legacy: result.parts.filter(part => part.legacy).map(part => part.name),
-    }
-  }
   if (!CHECKS[gate]) throw new Error(`unknown gate: ${gate}`)
   return { gate, ...evaluateGate(runDir, gate, version) }
 }
```

## 修复关联

`docs/distribution/run-playbook.md`, `packages/bizsim-pack/scripts/bsim/commands/check.ts`, `tests/cli/commands-errors.spec.ts`

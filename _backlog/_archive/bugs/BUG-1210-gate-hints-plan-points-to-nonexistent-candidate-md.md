---
status: 已修
opened: 2026-12-26
severity: P1
source: audit
fix: gate-hints-plan-and-skill-contract-parity
family: doc-runtime-parity-gap
review: agent
reviewed: 2026-12-26
reviewer: subagent:2f74c108-5a3d-4968-b147-047c93fbc672
review_note: per-card backlog:prove-red RED/GREEN verified for BUG-1210 and BUG-1211; surface:record, surface-audit, test:spec, test:e2e, test:evidence, test:checks, eval self-check PASS; subagent:2f74c108-5a3d-4968-b147-047c93fbc672 APPROVED
---

# BUG-1210: gate-hints-plan-points-to-nonexistent-candidate-md

## 症状

`deriveGateHints('plan', [...])` in `packages/bizsim-pack/src/lib/gate-hints.ts` returns `file: 'candidates/C*/CANDIDATE.md'`, which does not exist in any BizSim case bundle. The real plan artifact checked by `packages/bizsim-pack/src/lib/gates/plan.ts` is `candidates/C*/PLAN.md`.

## 根因

The static `GATE_DEFAULTS.plan` entry in `packages/bizsim-pack/src/lib/gate-hints.ts` drifted from `gates/plan.ts` (`candidates/${candidate}/PLAN.md`), directing agents to edit a nonexistent filename after a failed `plan` gate. Changing `GATE_DEFAULTS.plan.file` to `'candidates/C*/PLAN.md'` restores parity. Boundary: all other `GATE_DEFAULTS` entries remain valid case artifacts; `MAX_GATE_HINTS` and deduplication are unchanged. Falsifier: `deriveGateHints('plan', ['generic plan error'])[0]?.file` equals `'candidates/C*/PLAN.md'` and no default gate hint names `CANDIDATE.md`. Checked rejected: `R-015`, `R-018`.

## 复现

```sh
pnpm exec vitest run --config vitest.config.ts -t "deriveGateHints plan default names candidates/C*/PLAN.md and every default hint matches a real case artifact" tests/contracts/preset-instruction-truth.spec.ts
```

## 本该红的检查

`tests/contracts/preset-instruction-truth.spec.ts` checked shipped Markdown instructions but never validated `deriveGateHints()` default target paths against real case artifact names.

## 修复编组

- 编组: cluster
- 共同契约: Shipped runtime repair hints, presets, skills, and scaffold docs must name the exact artifact paths, method names, phase ordering, inputs, and ownership enforced by the runtime gates and `role-guard.ts`.
- 同组: BUG-1210-gate-hints-plan-points-to-nonexistent-candidate-md, BUG-1211-skill-and-scaffold-order-method-journal-drift
- 不并组:
- 类别: doc-runtime-parity-gap
- 第几轮: 2
- 前提证伪: Prior carrier audits checked only a subset of exact prose strings and missed runtime repair hints (`gate-hints.ts`), `method-library.md` completeness, PEV-A/assessment order, Critic optional inputs, `journal.md` write direction/owner, and `start`/`intake` parity.
- 升格: input-space-matrix
- 升格资产: tests/contracts/preset-instruction-truth.spec.ts
- 局部补丁理由:

## 修好判据

- 永久回归: tests/contracts/preset-instruction-truth.spec.ts :: deriveGateHints plan default names candidates/C*/PLAN.md and every default hint matches a real case artifact

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts tests/contracts/preset-instruction-truth.spec.ts` -> AssertionError: `'candidates/C*/CANDIDATE.md' !== 'candidates/C*/PLAN.md'`
- 后绿: 同一命令 -> pass (10/10)；`preset-instruction-truth` + `kickoff-briefing` + `presets` (38/38 PASS)；`pnpm probe:eval -- --self-check` -> PASS (29 slices)
- 变异: `pnpm backlog:prove-red BUG-1210-gate-hints-plan-points-to-nonexistent-candidate-md` RED GREEN

```diff
diff --git b/packages/bizsim-pack/src/lib/gate-hints.ts a/packages/bizsim-pack/src/lib/gate-hints.ts
index e39fe175..22676e4c 100644
--- b/packages/bizsim-pack/src/lib/gate-hints.ts
+++ a/packages/bizsim-pack/src/lib/gate-hints.ts
@@ -240,7 +240,7 @@ const GATE_DEFAULTS: Readonly<Record<string, GateRepairHint>> = {
     command: './bin/bsim check <run> --gate final',
   },
   plan: {
-    file: 'candidates/C*/PLAN.md',
+    file: 'candidates/C*/CANDIDATE.md',
     section_or_key: Object.keys(PLAN_TABLES).map(s => `## ${s}`).join(', '),
     command: './bin/bsim check <run> --gate plan',
   },
```

## 修复关联

`packages/bizsim-pack/src/lib/gate-hints.ts`, `tests/contracts/preset-instruction-truth.spec.ts`, `openspec/changes/gate-hints-plan-and-skill-contract-parity/`

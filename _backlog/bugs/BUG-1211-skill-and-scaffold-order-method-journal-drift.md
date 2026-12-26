---
status: 修就绪
opened: 2026-12-26
severity: P1
source: audit
fix: gate-hints-plan-and-skill-contract-parity
family: doc-runtime-parity-gap
---

# BUG-1211: skill-and-scaffold-order-method-journal-drift

## 症状

Five shipped agent-instruction / scaffold carriers drift from runtime contracts:
1. `reference/method-library.md` omits `domain-analysis` and `multi-period-cashflow` even though both skills ship.
2. `simulate/SKILL.md` vs `synthesize/SKILL.md` disagree on whether `assessment/ASSESSMENT.md` and `assessment/DECISIONS.md` are drafted before PEV-A validation.
3. `critic/preset.patch.yml` and `critic/skills/red-team/SKILL.md` list `assessment/` and `panel/` as unconditional inputs even when red-team runs before they are drafted.
4. `scaffold/templates/run/journal.md` says `Any role may add a short entry; newest on top` and `reference/OWNERS.md` says `any role, append-only`, contradicting `ledger.ts` (bottom-append) and `role-guard.ts` (Lead/`bsim` only; workers cannot write `journal.md`).
5. `start/SKILL.md` omits `--authorize-candidates` and `intake/SKILL.md` omits kickoff-briefing / plain-language H0 header (`确认问题` / `"Frame"`) parity.

## 根因

Shipped skills, presets, and scaffold templates were updated separately without a cross-carrier contract test asserting mutual consistency with `ledger.ts`, `role-guard.ts`, and `presets/*/skills/`. Aligning all 9 files restores single-truth guidance while preserving `start/SKILL.md <= 6,270 B` and resident preset patch budgets (`lead <= 6,200 B`, `totals <= 16,500 B`). Boundary: no existing assertion in `preset-instruction-truth.spec.ts`, `kickoff-briefing.spec.ts`, or `presets.spec.ts` is weakened. Falsifier: the five-invariant parity test in `tests/contracts/preset-instruction-truth.spec.ts` fails red before the carrier updates and passes green after. Checked rejected: `R-015`, `R-018`.

## 复现

```sh
pnpm exec vitest run --config vitest.config.ts -t "shipped skills, method-library, simulate/PEV order, critic inputs, and journal ownership stay mutually consistent" tests/contracts/preset-instruction-truth.spec.ts
```

## 本该红的检查

`tests/contracts/preset-instruction-truth.spec.ts` checked only that methods listed in `method-library.md` exist as skills (one-way), not the reverse, and did not check PEV-A/assessment drafting order, optional Critic inputs, `journal.md` append direction/owner, or `start`/`intake` parity.

## 修复编组

- 编组: cluster
- 共同契约: Shipped runtime repair hints, presets, skills, and scaffold docs must name the exact artifact paths, method names, phase ordering, inputs, and ownership enforced by the runtime gates and `role-guard.ts`.
- 同组: BUG-1210-gate-hints-plan-points-to-nonexistent-candidate-md
- 不并组:
- 类别: doc-runtime-parity-gap
- 第几轮: 2
- 前提证伪: Prior carrier audits checked only one-way method existence and isolated prose strings, missing reverse skill coverage, phase-ordering contradictions, write-guard drift, and pre-case/H0 parity gaps.
- 升格: input-space-matrix
- 升格资产: tests/contracts/preset-instruction-truth.spec.ts
- 局部补丁理由:

## 修好判据

- 永久回归: tests/contracts/preset-instruction-truth.spec.ts :: shipped skills, method-library, simulate/PEV order, critic inputs, and journal ownership stay mutually consistent

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts tests/contracts/preset-instruction-truth.spec.ts` -> AssertionError: `method-library must list domain-analysis`
- 后绿: 同一命令 -> pass (10/10)；`surface-audit` clean (`start/SKILL.md` 6109B/6270B)；`extension-catalog.spec.ts` (4/4)；`snapshot-scenarios.e2e.ts` (4/4)；`pnpm test:checks` PASS；`pnpm probe:eval -- --self-check` PASS (29 slices)
- 变异: pnpm backlog:prove-red BUG-1211-skill-and-scaffold-order-method-journal-drift (待实跑覆盖)

```diff
pending
```

## 修复关联

`packages/bizsim-pack/scaffold/templates/run/reference/method-library.md`, `packages/bizsim-pack/scaffold/templates/run/journal.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OWNERS.md`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`, `packages/bizsim-pack/presets/critic/preset.patch.yml`, `packages/bizsim-pack/presets/critic/skills/red-team/SKILL.md`, `snapshots/surface/assembled.json`, `docs/reference/extension-catalog.generated.md`, `tests/contracts/preset-instruction-truth.spec.ts`, `openspec/changes/gate-hints-plan-and-skill-contract-parity/`

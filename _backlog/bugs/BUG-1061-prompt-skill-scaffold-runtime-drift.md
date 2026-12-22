---
status: 调查中
opened: 2026-12-23
severity: P1
source: audit
fix: none
family: round6-prompt-runtime-drift
---

# BUG-1061: prompt/skill/scaffold instructions drift from runtime gates and CLI usage

## 症状

Four concrete mismatches exist between model-facing pack prompts/skills/scaffold docs and the live runtime gates/CLI:
1. Both `packages/bizsim-pack/presets/validator/preset.patch.yml` and `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md` omit the mandatory `validated_by: validator` header enforced by `packages/bizsim-pack/src/lib/gates/pev.ts` (`VALIDATE.md missing validated_by`). Additionally, `preset.patch.yml` omits `source_iteration`, `source_basis_digest`/`plan_digest`, `comparison_round`, `## Hook results`, and `## Findings`.
2. `packages/bizsim-pack/scripts/bsim/commands/ledger.ts` (`decide.usage`, printed by `bsim --help`) lists `--type <frame_run|basis_authorize|review_route|block_disposition|candidate_selection|candidate_disposition>` and omits `research_approve`, even though `DECISION_TYPES` in `packages/bizsim-pack/src/lib/ledger.ts` accepts it and `packages/bizsim-pack/src/hitl/egress.ts` governs it.
3. `packages/bizsim-pack/scaffold/templates/run/reference/EVIDENCE.md` claims `"The PEV gate checks only active_candidate; a non-active lane is superseded."`, contradicting `packages/bizsim-pack/src/lib/gates/pev.ts`, which checks every member in `comparisonSet(runDir)` whenever `comparison_round >= 1` (and leaves `active_candidate` null for multi-member sets).
4. `packages/bizsim-pack/presets/lead/skills/start/SKILL.md` says `"and stop option (recommended first)"`, misleadingly reading as if `stop` carries `(Recommended)` first (contradicting `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`, where Confirm is `(Recommended)` first and Stop is last). Also, `packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md` omits `authorize` and `brief` from the `reviewed` and `closed` gate columns, though `packages/bizsim-pack/src/lib/gates/phase-gates.ts` enforces both on v9+ runs.

## 根因

Model-facing prompt/skill/scaffold docs are maintained separately from the runtime constants/tables (`DECISION_TYPES`, `phaseGates`, `checkPev`, `checkValidatorEvidence`) with no parity check asserting that documented headers, CLI `--type` enums, gate lists, and PEV lane semantics match the live code.

Boundary: changing prompt/skill/scaffold text must keep `pack` / `surface-source` / `docs-links` / `terms` gates green and preserve existing v7/v8 legacy case compatibility notes; do not weaken `pev.ts`, `phase-gates.ts`, or `ledger.ts` to match stale prose.

## 复现

Verified directly against live repository files and exports:
1. `grep -n 'validated_by' packages/bizsim-pack/presets/validator/preset.patch.yml packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`
   - Observed: `NO validated_by in validator preset or skill`
   - Expected: both instruct the Validator to emit `validated_by: validator` matching `checkValidatorEvidence` in `packages/bizsim-pack/src/lib/gates/pev.ts`.
2. Inspect `COMMANDS.decide.usage` vs `DECISION_TYPES`:
   - Observed:
     ```text
     DECISION_TYPES: ["frame_run","basis_authorize","review_route","research_approve","block_disposition","candidate_selection","candidate_disposition"]
     usage includes research_approve: false
     ```
   - Expected: `decide.usage` matches `DECISION_TYPES` (or notes `research_approve` as human-only/fenced).
3. Compare `packages/bizsim-pack/scaffold/templates/run/reference/EVIDENCE.md` (`PEV gate checks only active_candidate`) with `checkPev` in `packages/bizsim-pack/src/lib/gates/pev.ts` (`comparisonSet(runDir)` loop).
4. Compare `packages/bizsim-pack/presets/lead/skills/start/SKILL.md` (`stop option (recommended first)`) with `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`, and `packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md` (`reviewed`/`closed` gate columns) with `PHASE_GATES` in `packages/bizsim-pack/src/lib/gates/phase-gates.ts`.

## 本该红的检查

检查面：模型提示词/脚手架与运行时契约一致性（断言覆盖）。当前没有任何门禁交叉比对 `presets/`、`skills/`、`scaffold/templates/run/reference/` 中的枚举、必写 header 或门禁列表与 `src/lib/gates/`、`src/lib/ledger.ts`、`scripts/bsim/commands/` 的真实定义。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/gates/surface-source.test.ts` :: `validator preset/skill name validated_by, decide usage matches DECISION_TYPES, and reference docs match phase-gates and multi-member PEV-C`
- 必须保持：既有 pack 构建、v9 门禁规则与零审批/双语文案门禁保持绿色。

## 红绿证据

- 先红: 待落修时补齐（当前 `调查中`）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1061`（反向补丁待落修时填）

## 修复关联

- `packages/bizsim-pack/presets/validator/preset.patch.yml`
- `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`
- `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`
- `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`
- `packages/bizsim-pack/scaffold/templates/run/reference/EVIDENCE.md`
- `packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md`
- `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`
- `packages/bizsim-pack/src/lib/gates/pev.ts`
- `packages/bizsim-pack/src/lib/gates/phase-gates.ts`
- `packages/bizsim-pack/src/lib/ledger.ts`
- `packages/bizsim-pack/src/hitl/egress.ts`

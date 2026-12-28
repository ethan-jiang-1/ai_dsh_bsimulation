# Proposal: public-seam-skills

## Why

`public-seam-cli` 修了 CLI/gate 回执与 `## Sources` 投影；case 可见的 skill 载体仍有四处不回答 WHAT：`intake/SKILL.md:51` 字面点名 `human/ANSWERS.json`（h0 T1 被引去读答案 → oracle-answers-read）；validator 只说 `pev/<lane>/iter-<n>/PLAN.md`，不说 lane 是 `a`（W2 validator T1/T2/T3 找到 PLAN 前 12/5/3 次 `FsError`）；`basis/SKILL.md` 只列 `sources.json` 字段名，不给形状（W2 basis T2 写 `schema_version` 撞 `basis/sources.json schema must be 1`，36 calls 才改对）；`--seed-sources` 需要已有 `basis/BASIS.md` 却未写明。这些是 `public-seam-cli` 的 skill 侧配对，仍然属于「公开 seam 自证契约」。

## 可观察断言

- 入口: Lead `intake` / `basis` skills、validator `pev-validate` skill（+ validator preset）
- 看到: `intake` 不再出现 `human/ANSWERS.json`；validator 写出 `pev/a/iter-<n>` 与 `candidates/<id>/pev/c/iter-<n>`；`basis/SKILL.md` 带 `sources.json` 最小 schema（顶层 `"schema":1`）与 `--seed-sources` 前置（先有 `basis/BASIS.md` 的 `## Sources` 节）；surface snapshot 已重录。
- 反例: 回退任一文本 → 新 contract 断言红；surface snapshot 不重录 → surface gate 红；字节预算超限 → `presets.spec.ts` 红。

## What Changes

- `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`：`--owner operator` 的说明去掉 `human/ANSWERS.json` 字面，改为 "when the answer was operator-supplied"。
- `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md` + `presets/validator/preset.patch.yml`：写清 assessment lane `pev/a/iter-<n>/PLAN.md` 与 candidate lane `candidates/<id>/pev/c/iter-<n>/PLAN.md`。
- `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`：补 `basis/sources.json` 最小 schema（顶层 `"schema":1`，非 `schema_version`）；写明 `--seed-sources` 需要已有带 `## Sources` 的 `basis/BASIS.md`（先写文件再 seed）。
- `snapshots/surface/assembled.json` 重录；`tests/contracts/preset-instruction-truth.spec.ts` 加载体断言。
- 明确不做：不改 CLI/代码（`public-seam-cli` 已做）；不改 oracle / legacy / vendor；不新增 gate；不加新 prompt 段落/禁令。

## Capabilities

### New Capabilities

- none: `skip_specs: true` + `x-conforms-to: agent/orchestration::Lead maintains one durable run goal that yields at human checkpoints`

### Modified Capabilities

- none: `skip_specs: true`

## Impact

- Owner files: `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`, `packages/bizsim-pack/presets/validator/preset.patch.yml`, `snapshots/surface/assembled.json`, `tests/contracts/preset-instruction-truth.spec.ts`
- Compatibility: `PINNED_LEGACY_SHA` untouched; `lead.patchBytes`/`totals.patchBytes` stay under budgets; no schema version change
- Acceptance: contract suites, `pnpm verify:fast`, organic/legacy `--self-check`

## Decomposition

- source_issue: `2026-12-29-round3-public-seam-truth`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: 与 `public-seam-cli` 同一「公开 seam 自证契约」议题，但 skill 侧不走 spec delta，按机制拆为第二个 change（skip_specs + x-conforms-to）
- not_split_because: CLI 与 skill 共用同一套 W2 证据；先 CLI（gate 回执/投影）再 skill（载体），避免半修复
- landing_order: public-seam-cli（已归档）→ public-seam-skills

## Change Focus

- primary owner: `packages/bizsim-pack/presets/{lead/skills/{intake,basis},validator}`
- seam: skill
- bounded question: 能不能让 case 可见的 skill 载体说出真实 lane、真实 schema、真实 seed 前置，并不再点名禁读文件？
- adjacent contracts: `agent/orchestration::Lead maintains one durable run goal that yields at human checkpoints`; `R-015`; `T-034`
- evidence seam: `tests/contracts/preset-instruction-truth.spec.ts`, `tests/contracts/presets.spec.ts`, `tests/contracts/surface.spec.ts`
- not in scope: CLI/gate code、oracle、legacy、vendor、new gate、新的禁令段落
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: shipped skill carriers (`presets/lead/skills/*`, `presets/validator/skills/*`)
- discovery entry: Lead `basis` skill / validator `pev-validate` skill
- earliest capture layer: `tests/contracts/preset-instruction-truth.spec.ts`

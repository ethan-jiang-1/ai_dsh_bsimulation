# Proposal: presets-localized-and-worker-scoping

## Why

The five BizSim `preset.patch.yml` definitions currently set `order: 1..5`, directly colliding with DSH's built-in presets (`standard: 1, ptc: 2, minimal: 3, cordis: 4`) so BizSim Lead and internal worker presets interleave alphabetically/by-order in the Composer preset dropdown (`BUG-304`). In addition, every preset's `description` is hardcoded in Chinese only (`description: 商业推演主编...`, `域分析——按任务书的 lens...`) and exposes internal implementation jargon (`lens`, `kill criteria`, `PLAN`, `hooks`, `VALIDATE`, `PEV`, `verdict`, `work 文件`) to end users in both `en` and `zh` locales without clarifying that `analyst`/`critic`/`panelist`/`validator` are internal subagents.

## 可观察断言

- 入口: DSH Composer 主预设选择下拉框（中英文界面）。
- 看到: `BizSim Lead`（`order: 0`）清晰排在最前，`analyst`/`critic`/`panelist`/`validator` 聚合于末尾（`order: 91..94`）不与 DSH 内置预设交叉；5 个预设的 `description` 均提供自然双语且无 `lens`/`PEV`/`VALIDATE`/`hooks`/`work 文件` 等内部术语，4 个 worker 明确标注「Internal subagent / 内部子代理」。
- 反例: 若任意 `preset.patch.yml` 改回 `order: 1..5`、仅写单语中文或含上述内部术语，`tests/contracts/presets.spec.mjs` 立即变红。

## What Changes

- Set `lead` preset `order: 0` (distinct from DSH built-ins `1..4`) and group `analyst`/`critic`/`panelist`/`validator` at `order: 91..94`.
- Update all five `preset.patch.yml` `description` strings to concise bilingual (`EN / 中文`) copy free of internal workflow jargon, explicitly framing the four worker presets as internal subagents spawned by BizSim Lead.
- Re-record `snapshots/surface/assembled.json` via `checks/release/profile-smoke.mjs --record-surface`.
- 明确不做：不修改 `vendor/dsh` 的 `AgentPreset` schema 或 preset i18n 加载器，不改变 `lead` 或 worker 的 `persona.prefix` 行为指令。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `distribution`: non-interleaving preset ordering (`lead: 0`, internal workers `91..94`) and localized, jargon-free preset descriptions in `presets/*/preset.patch.yml`.

## Impact

- Owner files: `packages/bizsim-pack/presets/{lead,analyst,critic,panelist,validator}/preset.patch.yml`, `snapshots/surface/assembled.json`, `tests/contracts/presets.spec.mjs`
- Compatibility: Uses only existing DSH `AgentPreset` fields (`id`, `name`, `description`, `order`, `plugins`); zero schema change.
- Acceptance: `node --test tests/contracts/presets.spec.mjs tests/contracts/surface.spec.mjs tests/contracts/executive-language.spec.mjs && pnpm typecheck` and `pnpm backlog:prove-red BUG-304-preset-descriptions-hardcoded-zh-and-subagents-exposed-in-composer`.

## Decomposition

- source_issue: `BUG-304-preset-descriptions-hardcoded-zh-and-subagents-exposed-in-composer`
- change_count: 1
- this_change: `presets-localized-and-worker-scoping`
- carried_issues: none
- why_this_many: single pack preset-metadata contract across the 5 `preset.patch.yml` files
- not_split_because: ordering (`0` / `91..94`) and localized worker-scoped descriptions jointly govern the Composer dropdown UX for BizSim presets
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/presets/*/preset.patch.yml`
- seam: config
- bounded question: How should BizSim presets order and describe themselves within DSH's fixed `AgentPreset` schema so Lead leads the picker cleanly and internal workers carry clear bilingual framing?
- adjacent contracts: `tests/contracts/surface.spec.mjs` assembled surface snapshot; `tests/contracts/executive-language.spec.mjs` persona rules
- evidence seam: `tests/contracts/presets.spec.mjs`
- not in scope: adding `hidden` or multi-locale object fields to `vendor/dsh` `AgentPreset` schema
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/presets/*/preset.patch.yml`
- discovery entry: DSH Web Composer preset picker dropdown
- earliest capture layer: `tests/contracts/presets.spec.mjs`

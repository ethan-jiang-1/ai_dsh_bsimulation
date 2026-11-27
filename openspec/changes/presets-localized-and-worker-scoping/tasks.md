# Tasks

## 1. Preset metadata & snapshot update

- [x] 1.1 Add RED regression test `tests/contracts/presets.spec.mjs :: presets define localized descriptions and avoid exposing internal worker presets without clear framing`
- [x] 1.2 Update `order` and bilingual `description` in all five `packages/bizsim-pack/presets/*/preset.patch.yml` manifests
- [x] 1.3 Re-record `snapshots/surface/assembled.json` with `node checks/release/profile-smoke.mjs --record-surface`

## 2. Sighting

- [x] 2.1 Real entry: DSH Web Composer preset dropdown displaying `BizSim Lead` first and grouped `Internal subagent` worker presets at bottom
- [x] 2.2 Falsifier: reverse patch on `packages/bizsim-pack/presets` via `pnpm backlog:prove-red BUG-304-preset-descriptions-hardcoded-zh-and-subagents-exposed-in-composer`

## Delivery Record

- 外部行为: Composer 预设列表将 `BizSim Lead` 置于首位（`order: 0`），4 个内部子代理预设集中分组至末尾（`order: 91..94`）并以自然中英双语明确标注其内部子代理属性，去除内部工作流术语。
- 影响面: `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/presets/analyst/preset.patch.yml`, `packages/bizsim-pack/presets/critic/preset.patch.yml`, `packages/bizsim-pack/presets/panelist/preset.patch.yml`, `packages/bizsim-pack/presets/validator/preset.patch.yml`, `snapshots/surface/assembled.json`, `tests/contracts/presets.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `DSH_BIN="$(whence -p dsh)" node checks/release/profile-smoke.mjs --record-surface` (profile/shared/standalone smoke PASS), `node --test tests/contracts/presets.spec.mjs tests/contracts/surface.spec.mjs tests/contracts/executive-language.spec.mjs && pnpm typecheck` (17/17 PASS + typecheck PASS)
- 证据坐标: `tests/contracts/presets.spec.mjs` :: `presets define localized descriptions and avoid exposing internal worker presets without clear framing`
- 先红检查: `node --test tests/contracts/presets.spec.mjs` (1 fail before fix)
- 未执行的检查: none

## Deviation Register

- none: uses public DSH `AgentPreset` schema fields without modifying read-only `vendor/dsh`

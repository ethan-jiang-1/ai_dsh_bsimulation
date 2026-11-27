# Tasks

## 1. Picker copy and stall recovery (`BUG-299`)

- [x] 1.1 Add RED regression test `pickProject uses selection copy instead of new.submitting and recovers cleanly when picker stalls or fails` in `tests/contracts/cockpit-cases-client.spec.mjs`
- [x] 1.2 Add `cases.picking` and `cases.pickUnavailable` in `dictionaries-zh.mjs` / `dictionaries-en.mjs`, guard `Cases` picker lifecycle with bounded timeout in `cases.mjs`, and run `pnpm build:client`
- [x] 1.3 Run `pnpm typecheck` and client contract tests; update `BUG-299` `## 红绿证据` and verify `pnpm backlog:prove-red`

## 2. Sighting

- [x] 2.1 Real entry: click "选择项目目录" / "Choose a project folder" on empty `Cases` surface when picker stalls or rejects; observe `cases.picking` then recovery to `cases.pickUnavailable`
- [x] 2.2 Falsifier: revert `cases.mjs` / dictionary changes; `cockpit-cases-client.spec.mjs` goes RED

## Delivery Record

- 外部行为: 空工作区 Cases 页面点击「选择项目目录」展示双语 `cases.picking`（`正在选择目录…` / `Selecting folder…`），在选择器超时挂起或失败时恢复按钮可点击状态并给出清晰指引，取消（`null`）保持零写盘并提示 `cases.pickCanceled`。
- 影响面: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-cases-client.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client && pnpm typecheck && node --test tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-client.spec.mjs` (63/63 pass); `pnpm backlog:prove-red BUG-299-cases-pick-project-stuck-creating-in-web`
- 证据坐标: `tests/contracts/cockpit-cases-client.spec.mjs` (`pickProject uses selection copy instead of new.submitting and recovers cleanly when picker stalls or fails`)
- 先红检查: node --test --test-name-pattern "pickProject uses selection copy" tests/contracts/cockpit-cases-client.spec.mjs -> AssertionError ('undefined' !== 'string' for ZH['cases.picking']; pick button disabled false !== true on stalled promise)
- 未执行的检查: none

## Deviation Register

- none: fixed directly inside existing `Cases` and bilingual dictionary owner modules

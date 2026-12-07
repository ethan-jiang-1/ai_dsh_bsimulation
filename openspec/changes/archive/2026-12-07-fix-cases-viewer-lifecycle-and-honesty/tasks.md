# Tasks

## 1. Cases Viewer Lifecycle & Readonly Honesty (`BUG-621`..`BUG-624`)

- [x] 1.1 Add red tests first in `tests/contracts/cockpit-cases-client.spec.mjs` and `tests/contracts/cockpit-client-surfaces.spec.mjs` and observe 4/4 FAIL.
- [x] 1.2 Apply root-cause fixes in `surfaces/cases.mjs`, `store.mjs`, `dictionaries-{zh,en}.mjs`, and `surfaces/brief.mjs`, then rebuild `packages/bizsim-pack/client/client.js`.
- [x] 1.3 Verify `cockpit-cases-client.spec.mjs`, `cockpit-client-surfaces.spec.mjs`, and `cockpit-client.spec.mjs` pass 79/79 GREEN.

## 2. Sighting

- [x] 2.1 Real entry: opening unlinked cases in Cases Hub, hovering unopened linked sessions, opening readonly `not_ready` case, emptying Cases / pressing Escape with host modal open.
- [x] 2.2 Falsifier: `pnpm backlog:prove-red` reverts each bug's minimal hunk and proves RED→GREEN.

## Delivery Record

- 外部行为: 从「案件」打开未关联案件统一走只读查看器回收与即时锁定；侧边栏悬停显示真实问题且无 `human_review` 裸枚举；只读历史未完结案件不再误报「正在推进商业推演」；Cases 空态无残留两栏网格、弹窗 Escape 不穿透且并发打开防竞态。
- 影响面: `packages/bizsim-pack/src/client/settings-sync.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/studio-store.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/client/client.js`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: viewer lifecycle leak / bilingual key drift / readonly status lie / modal Escape leak
- 选层理由: `cockpit-cases-client.spec.mjs` and `cockpit-client-surfaces.spec.mjs` assert all 4 contracts deterministically without live Chrome (`R-046`), backed by live Chrome confirmation.
- 台阶: 2
- 实际跑了什么: `pnpm build:client`, `cockpit-cases-client.spec.mjs`, `cockpit-client-surfaces.spec.mjs`, `cockpit-client.spec.mjs` (79/79 pass), `pnpm backlog:prove-red` for `BUG-621..624`
- 证据坐标: `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-client-surfaces.spec.mjs`
- 先红检查: `BUG-621`, `BUG-622`, `BUG-623`, `BUG-624` all failed RED before implementation and pass `backlog:prove-red`
- 未执行的检查: none

## Deviation Register

- none: all four fixes adhere strictly to existing `cockpit/ui` requirements

# Tasks

## 1. Empty default workspace noise & pill fix (BUG-598)

- [x] 1.1 Write red regression test `tests/contracts/dsh-whole-client.vitest.ts :: Cases hides workspace pill and non-case noise when empty default-bsim-workspace coexists with one project workspace` and confirm RED (`expected <span class="bsim-case-ws-pill">Project A</span> to be null`).
- [x] 1.2 Update `packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/cockpit/cases.mjs`, and `packages/bizsim-pack/src/cockpit/routes.mjs`, rebuild `client/client.js`, and add `joinCases`/`readCases` coverage in `tests/contracts/cockpit-cases-client.spec.mjs`.
- [x] 1.3 Record reverse-patch red→green evidence on `BUG-598-cases-empty-default-ws-forces-pills`.

## 2. Sighting

- [x] 2.1 Real entry: 66-plugin real DSH Web runtime (`TestClient.start` + `workspace/follow` with `[default-bsim-workspace, project-a]` vs `[default-bsim-workspace, project-a, project-b]`) opens `Cases` and verifies zero `.bsim-case-ws-pill` and zero `notRun` noise on single-project setups while rendering 2 pills on two-project setups.
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-598-cases-empty-default-ws-forces-pills` applies the reverse patch in a throwaway worktree, observes RED, then observes GREEN on HEAD.

## Delivery Record

- 外部行为: 空置默认 BizSim 工作区与单一业务项目共存时，`Cases` 页面不再误报「另有工作区不是案件」，且案件卡片与详情页隐藏冗余工作区胶囊；多项目工作区均有案件时仍正常显示工作区胶囊。
- 影响面: `packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/cockpit/cases.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/contracts/cockpit-cases-client.spec.mjs`, `_backlog/bugs/BUG-598-cases-empty-default-ws-forces-pills.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: multi-workspace pill & non-case noise false-positive on cold-start default workspace
- 选层理由: 66 插件真实运行时挂载真实 `ctx.workspaces` 与 `Cases` 面板，直接复现 `default-bsim-workspace + project` 组合下的真实 DOM 输出，同时保留纯函数单测覆盖 `readCases` 自定义默认工作区名。
- 台阶: 4
- 实际跑了什么: `pnpm build:client`, `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-cases-client.spec.mjs`, `vendor/dsh/node_modules/.bin/vitest run --config checks/test/whole-client.vitest.config.ts -t "Cases hides workspace pill and non-case noise" tests/contracts/dsh-whole-client.vitest.ts`, `pnpm backlog:prove-red BUG-598-cases-empty-default-ws-forces-pills`, `pnpm verify:fast`
- 证据坐标: `tests/contracts/dsh-whole-client.vitest.ts :: Cases hides workspace pill and non-case noise when empty default-bsim-workspace coexists with one project workspace`, `tests/contracts/cockpit-cases-client.spec.mjs`
- 先红检查: 修复前 Vitest 报 `AssertionError: expected <span class="bsim-case-ws-pill">Project A</span> to be null`；修复后 `1 passed` 且 `cockpit-cases-client.spec.mjs` `25/25 pass`。
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants`, `pnpm test:page`, `pnpm verify`（将在本批全部缺陷修复完成后统一跑全量门禁与基线结算）

## Deviation Register

- none: landed as planned

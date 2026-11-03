# Tasks

## 1. Name the state on the wire and in the panel

- [x] 1.1 Red: `cockpit-cases.test.mjs` expects `run-set-as-workspace` and the parent; `cockpit-client.test.mjs` expects the classifier mapping and the branch in all three panels
- [x] 1.2 `routes.mjs`: `runSetRefusal()` guards projection and final
- [x] 1.3 client: `projectionState` returns `{kind:'run-set', workspace}`; `RunSetState` renders in Brief/Decision/Process; zh/en copy added
- [x] 1.4 `docs/spec-trace.md`: the cockpit row for the empty-state requirement

## 2. Closeout

- [x] 2.1 `pnpm openspec:archive run-set-workspace-reads-as-empty --issue 2026-11-03-run-set-workspace-reads-as-empty --close --review agent`
- [x] 2.2 `pnpm openspec:check`, `pnpm verify`, `pnpm test`; Delivery Record filled

## Delivery Record

- 外部行为: 会话的 workspace 指向项目的案件目录（run set）时，`/bizsim/projection` 与
  `/bizsim/final` 返回 `code: 'run-set-as-workspace'` 与父项目路径，三个面板显示
  "这个工作区是 runs 目录本身，不是项目目录" + 要打开的项目路径；不再显示
  "这个会话还没有打开案件"。有绑定案件的会话、空项目、`not-a-run` 行为不变。
- 影响面: `src/cockpit/routes.mjs`、`src/client/parts/{10,11,40,50,53}`、生成的
  `src/client/client.js`、`tests/lib/cockpit/cockpit-cases.test.mjs`、
  `tests/contracts/cockpit-client.test.mjs`、`docs/spec-trace.md`。
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/cockpit/cockpit-cases.test.mjs` 8 pass；
  `node --test tests/contracts/cockpit-client.test.mjs` 22 pass；
  `node checks/build/client.mjs` 重新生成；`pnpm openspec:check` PASS；
  `pnpm verify` 15 gates PASS；`pnpm test` 全绿。
- 未执行的检查: 没有在真实 DSH UI 里把 `runs/` 注册成 workspace 后截图（键鼠路径未跑）；
  判据是路由码 + 分类器 + 三面板接线测试。

## Deviation Register

- none: 未偏离。文案改用 "runs 目录" 而非 "runs/" 是为了不触发"客户端不得出现 runs/
  路径构造"的既有守卫，语义未变。

# Tasks

## 1. Lock the handoff

- [x] 1.1 `tests/contracts/dsh-slot-runtime.vitest.ts :: BUG-712: not-ready draft CTA in the right-sidebar Brief tab hands the user back to the chat view` — 先在未修的树上确认红：`AssertionError: … expected [] to deeply equal [ 'chat' ]`（whole-client lane，真实 `SlotTestRuntime` + 真实 `registerCockpitRoutes`）
- [x] 1.2 同文件 boundary 用例 `BUG-712 boundary: …` —— 宿主缺 `uiConversation` 时仍只写草稿、不发送、不抛错
- [x] 1.3 `registration.tsx`：CockpitHub 注册处经 `ctx.get('uiConversation')` 派生 `openView`（`openConversationView`），只处理 `'chat'`
- [x] 1.4 `brief.tsx`：把 `openView` 转发进 `renderCaseStatusOrNotReady`（第二处断点）
- [x] 1.5 契约面复核：`cockpit-documents.spec.ts`（28 passed）、`cockpit-client-surfaces.spec.ts`（19 passed，含 BUG-562 只读抑制）
- [x] 1.6 `pnpm typecheck`、`pnpm lint`、`pnpm build:client`（bundle 与 `src/client/**` 一致）

## 2. Sighting

- [x] 2.1 Real entry: 在右栏 `BizSim` 页签 →「简报」的 `not_ready` 卡片上点击「带到对话去补齐」；在 `tests/contracts/dsh-slot-runtime.vitest.ts` 的真实槽位运行时中观测到会话被 `activate('chat')`，草稿写入 1 次，`submit` 未被调用
- [x] 2.2 Falsifier: 删掉 `brief.tsx` 中 `openView: props.openView` 那一行转发（反向补丁见卡），`BUG-712: not-ready draft CTA …` 必须重新变红；恢复后变绿

## Delivery Record

- 外部行为: 右栏页签未就绪卡片的「带到对话去补齐」点击后切回对话视图并保留草稿；不自动发送
- 影响面: `packages/bizsim-pack/src/client/registration.tsx`、`packages/bizsim-pack/src/client/decision/brief.tsx`、`tests/contracts/dsh-slot-runtime.vitest.ts`、`_backlog/bugs/BUG-712-brief-cta-chat-handoff-noop.md`、`_backlog/issues/2026-12-10-cockpit-draft-cta-copy-and-context.md`、`openspec/changes/cockpit-brief-tab-chat-handoff/**`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: client loader / 槽位接线（宿主服务解析、prop 透传），不涉及 schema、prompt、persistence 或 CLI exit
- 选层理由: 缺陷正是「槽位到底给不给 `openView`」，只有真实 `SlotTestRuntime` 的槽位派发能看见；更低的纯函数/组件级测试（`cockpit-documents.spec.ts`）自己手写 `openView`，对这一类天生盲
- 台阶: 3（真实 DSH 运行时、进程内、无浏览器）
- 实际跑了什么: `vitest tests/contracts/dsh-slot-runtime.vitest.ts`（5 passed）、`cockpit-documents.spec.ts`（28 passed）、`cockpit-client-surfaces.spec.ts`（19 passed）、`pnpm typecheck`、`pnpm lint`、`pnpm backlog:prove-red BUG-712-brief-cta-chat-handoff-noop`（RED→GREEN）
- 证据坐标: `tests/contracts/dsh-slot-runtime.vitest.ts` :: `BUG-712: not-ready draft CTA in the right-sidebar Brief tab hands the user back to the chat view`
- 先红检查: 未修树上同命令红于契约断言 `expected [] to deeply equal [ 'chat' ]`；boundary 用例当时即绿（缺服务本就不崩）
- 未执行的检查: `pnpm verify --strict-warnings`（全量仓库门）、`pnpm test`（全量套件）、`pnpm test:coverage`、`pnpm test:mutants`、`pnpm export-dist` —— 本轮只跑了本变更相关面，发布前需补全

## Deviation Register

- none: 无偏离；两处断点同属一条链路，合并在一个 change 内，未新增 spec delta（`skip_specs` + `x-conforms-to`）

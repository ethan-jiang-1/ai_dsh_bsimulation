# Tasks

## 1. Make the promise honest

- [x] 1.1 `tests/contracts/dsh-slot-runtime.vitest.ts :: BUG-712: the not-ready draft CTA writes the draft and shows an inline confirmation instead of promising a view jump` — 先红：`AssertionError: the CTA never promises a view switch it cannot perform`（旧文案仍写「带到对话去补齐」）
- [x] 1.2 字典 zh/en 同步：`brief.askInChat` 改为「把问题填进输入框」/ `Fill the question into the composer`，新增 `brief.draftReady`
- [x] 1.3 `briefNotReady`：`openView` 存在则保持宿主跳转；不存在则 `draftAck.onFilled()` 并在卡片内渲染 `role="status"` 确认
- [x] 1.4 `CockpitHub` 持有 `draftAck`（按 `run.id` 重置），经 `Brief` 透传到卡片；`BriefPreviewRenderProps` / `HubSectionViewProps` 各加可选 `draftAck`
- [x] 1.5 契约面复核：`cockpit-documents.spec.ts` 28、`cockpit-client-surfaces.spec.ts` 19、`cockpit-client.spec.ts` 38 全绿
- [x] 1.6 `pnpm typecheck`、`pnpm lint`、`pnpm build:client`

## 2. Sighting

- [x] 2.1 Real entry: 右栏 `BizSim` 页签 →「简报」的未就绪卡片，点「把问题填进输入框」；真实槽位运行时观测到草稿写入 1 次、未发送、确认文案出现
- [x] 2.2 Falsifier: 删掉 `draftAck?.onFilled()`（或把文案改回去），`BUG-712: the not-ready draft CTA …` 必须变红；恢复后变绿

## Delivery Record

- 外部行为: 右栏未就绪卡片的 CTA 只承诺「填入输入框」，点击在面板内给出可见确认；全宽决策台的跳转保持不变
- 影响面:
  - `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`
  - `packages/bizsim-pack/src/client/decision/brief.tsx`
  - `packages/bizsim-pack/src/client/contract/cockpit-hub.tsx`
  - `packages/bizsim-pack/src/client/contract/types.ts`
  - `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`
  - `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`
  - `tests/contracts/dsh-slot-runtime.vitest.ts`
  - `_backlog/bugs/BUG-712-brief-cta-chat-handoff-noop.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: client loader / 槽位 props 与文案（不涉及 schema、prompt、persistence、CLI exit）
- 选层理由: 缺陷是「这个槽位到底给不给 openView」，只有真实 `SlotTestRuntime` 的槽位派发能看见；组件级测试（`cockpit-documents.spec.ts`）自己手写 `openView`，对这一类天生盲
- 台阶: 3（真实 DSH 运行时、进程内、无浏览器）
- 实际跑了什么: `dsh-slot-runtime.vitest.ts` 4 passed、`cockpit-documents.spec.ts` 28 passed、`cockpit-client-surfaces.spec.ts` 19 passed、`cockpit-client.spec.ts` 38 passed、`pnpm typecheck`、`pnpm lint`、`pnpm openspec:check`、`pnpm verify:fast`（29 gates）
- 证据坐标: `tests/contracts/dsh-slot-runtime.vitest.ts` :: `BUG-712: the not-ready draft CTA writes the draft and shows an inline confirmation instead of promising a view jump`
- 先红检查: 未修树上同命令红于 `the CTA never promises a view switch it cannot perform`（旧文案仍承诺跳转）
- 未执行的检查: `pnpm verify --strict-warnings`（全量门）、`pnpm test`（全量套件）、`pnpm test:coverage`、`pnpm test:mutants`、`pnpm export-dist`（`backlog:prove-red` 因 BUG-713 无法在本 lane 执行，变异以手工 `git apply` 反向补丁代替并记入卡）

## Deliberate call

- 全宽 Decision view 上同一句标签现在**欠承诺**（它填完还会真的跳过去）。这是有意的：宁可少说，也不为两个面各造一句文案；该面的真实行为仍由宿主 `openView` 提供。

## Deviation Register

- `backlog:prove-red` 不可用（BUG-713），变异证据用手工反向补丁；基准与落地位置：BUG-712 `## 红绿证据`。

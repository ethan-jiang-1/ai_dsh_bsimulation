# Tasks

## 1. Red tests first (contracts & host)

- [x] 1.1 在 `tests/contracts/cockpit-intake-concierge.spec.ts` 新增/更新红灯断言：验证空白态无 `.bsim-v7-head`/`.bsim-intake-formats`、点卡 2 切换 placeholder 并聚焦输入框（零 `setDraft`）、草稿态展示中性提示 + 唯一「清空草稿」按钮（调用 `setDraft('')` + `persistDraft()`）、`HeroOptionsEntry` 待处理案件计数，以及禁用旧内部术语/轻佻措辞。
- [x] 1.2 在 `tests/lib/host/host-default-workspace.spec.ts` 新增红灯用例：验证 `bootstrapDefaultWorkspace` 在 `BSIM_WORKSPACE` 指向 `default-bsim-workspace`（冷启动 + 已有历史注册）时调用 `setTitle('BizSim')`，同时对自定义目录叶名保持原名。

## 2. Implementation & Docs

- [x] 2.1 更新 `docs/architecture/cockpit-copy.md` 补充平等尊严语气规则，更新 `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts` 与 `dictionaries-en-intake.ts`（双语键集 1:1 完整、零 CJK 泄漏）。
- [x] 2.2 更新 `packages/bizsim-pack/src/client/contract/types.ts`、`packages/bizsim-pack/src/client/intake/quickstart.tsx`、`packages/bizsim-pack/src/client/contract/surface.css`：瘦身三卡、卡 2 自动聚焦、草稿态单按钮「清空草稿」、`HeroOptionsEntry` 复用 `rowNeedsHuman` 展示待处理计数，并删除冗余死代码与死样式。
- [x] 2.3 更新 `packages/bizsim-pack/src/host/default-workspace.ts`：`source === 'env'` 默认叶名路径补齐 `applyDefaultWorkspaceTitle`。
- [x] 2.4 更新受影响的既有契约/全链路测试（`cockpit-client.spec.ts`、`cockpit-intake-concierge.spec.ts`、`cockpit-expert-onboarding.spec.ts`、`dsh-whole-client-intake-expert.vitest.ts`、`dsh-whole-client-decision.vitest.ts`）与 `probes/e2e/ui-sweep.ts`，构建 `pnpm build:pack`。

## 3. Sighting & Closeout

- [x] 3.1 Real entry: 重启隔离 dev GUI (`bash tools/dev/gui.sh --restart --json --verify` -> `page 200; /bizsim/workspace ok`, pid `27156`) 并运行 `pnpm test:page`（`dom-replay.ts` `ok: true`，`composerNarrow390`、`v7CardTouchSafe`、`heroOptionsMounted`、`blankToolbarClean` 全绿）。
- [x] 3.2 Falsifier: 改动前新增测试 `UX v11-Final`（`AssertionError: zh dictionary must avoid patronizing/internal jargon`）与 `BSIM_WORKSPACE targeting default-bsim-workspace`（`Expected: "BizSim", Received: "default-bsim-workspace"`）均真红，实施后全绿。
- [x] 3.3 完成 `--review-packet`、fresh-context 双轴复核、`pnpm verify:closeout` 与原子归档（change + issue + research）。

## Delivery Record

- 外部行为: 首屏入口按红蓝对抗终审 UX v11-Final 落地——平等克制双语文案与语气规则、Hero 单次副标题、瘦身 3 卡（移除 `.bsim-v7-head` 与 `.bsim-intake-formats`）、点卡 2 自动聚焦输入框（零 `setDraft`）、草稿态中性提示 + 唯一「清空草稿」按钮、`HeroOptionsEntry` 0px 待处理案件计数、以及 `BSIM_WORKSPACE` 指向 `default-bsim-workspace` 时工作区标题友好化为 `BizSim`。
- 影响面: `_backlog/issues/2026-12-31-entry-first-screen-polish.md`, `_backlog/research/2026-12-31-entry-first-screen-delight/2026-12-31-red-blue-adversarial-review.md`, `_backlog/research/2026-12-31-entry-first-screen-delight/entry-first-screen-delight.md`, `_backlog/research/2026-12-31-entry-first-screen-delight/README.md`, `_backlog/research/2026-12-31-entry-first-screen-delight/ux/dsh-shell.css`, `_backlog/research/2026-12-31-entry-first-screen-delight/ux/index.html`, `_backlog/research/README.md`, `docs/architecture/cockpit-copy.md`, `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/surface.css`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/intake/quickstart.tsx`, `packages/bizsim-pack/src/host/default-workspace.ts`, `probes/e2e/ui-sweep.ts`, `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/cockpit-expert-onboarding.spec.ts`, `tests/contracts/cockpit-intake-concierge.spec.ts`, `tests/contracts/dsh-whole-client-decision.vitest.ts`, `tests/contracts/dsh-whole-client-intake-expert.vitest.ts`, `tests/lib/host/host-default-workspace.spec.ts`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: browser / contract / persistence
- 选层理由: 客户端入口 DOM、双语字典、焦点与草稿清空回写、390/1280 几何及宿主 `bootstrapDefaultWorkspace` 标题逻辑在 in-process client contract specs + whole-client + `dom-replay` (`test:page`) + host unit spec 中均可确定性捕获；纯静态 lint 无法覆盖真实 React 渲染、DOM 焦点、草稿持久化回调与窄屏几何。
- 台阶: 2
- 实际跑了什么: `pnpm verify --strict-warnings` (receipt HIT); `pnpm test:spec` (receipt HIT); `pnpm test:e2e` (receipt HIT); `pnpm test:checks` (receipt HIT); `pnpm test:client:whole` (receipt HIT); `pnpm test:page` (receipt HIT)
- 证据坐标: `tests/contracts/cockpit-intake-concierge.spec.ts` :: UX v11-Final: slim 3 cards without heading/footer, idea focus, draft Clear escape, pending cases count, and dignified copy; `tests/contracts/cockpit-client.spec.ts`; `tests/contracts/cockpit-expert-onboarding.spec.ts`; `tests/contracts/dsh-whole-client-intake-expert.vitest.ts`; `tests/contracts/dsh-whole-client-decision.vitest.ts`; `tests/lib/host/host-default-workspace.spec.ts` :: BSIM_WORKSPACE targeting default-bsim-workspace receives title BizSim on fresh and existing homes while custom leaf stays untouched; `probes/e2e/dom-replay.ts` (`runtime/e2e/dom/report.json`)
- 先红检查: `vitest run -t "UX v11-Final" tests/contracts/cockpit-intake-concierge.spec.ts` (FAIL: `zh dictionary must avoid patronizing/internal jargon`) + `vitest run -t "BSIM_WORKSPACE targeting default-bsim-workspace" tests/lib/host/host-default-workspace.spec.ts` (FAIL: `Expected "BizSim", Received "default-bsim-workspace"`) -> 实施后均 PASS
- 未执行的检查: none
- 删除项: 删除 `packages/bizsim-pack/src/client/intake/quickstart.tsx` 中的 `dismissedBySession` 死状态、`.bsim-v7-head` 冗余标题行与 `.bsim-intake-formats` 重复单份提示行；删除 `surface.css` 中不再使用的 `.bsim-v7-head`/`.bsim-v7-title`/`.bsim-intake-formats` 规则；删除中英字典中已退役键 `intake.singleHint`、`intake.cue.ideaOnly`、`quickstart.dismiss`。

## Deviation Register

- none: 按 `openspec/changes/entry-first-screen-polish/design.md` 原定方案落地，无偏离。

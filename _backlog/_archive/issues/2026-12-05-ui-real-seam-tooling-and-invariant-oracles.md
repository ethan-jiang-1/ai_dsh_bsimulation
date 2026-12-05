---
status: 已结
opened: 2026-12-05
type: Task
review: agent
reviewed: 2026-12-05
reviewer: subagent:dd4d9dee-4aa1-4282-864c-fea34decb723
review_note: AC1: tools/backlog/prove-red.mjs + tests/checks/backlog/prove-red.test.mjs + probes/analyze/escape-rate.mjs PASS; AC2: checks/types/dsh-client-bridge.d.ts + tests/contracts/dsh-client-contracts.spec.mjs + packages/bizsim-pack/src/client/dsh-primitives.mjs PASS; AC3: tests/contracts/cockpit-surface-parity.spec.mjs + tests/contracts/dsh-whole-client.vitest.ts PASS; AC4: probes/e2e/dom-replay.mjs + tools/dev/hooks/pre-push PASS; AC5: openspec/schemas/bizsim/templates/design.md + docs/engineering/testing.md + pnpm openspec:check + pnpm verify:fast PASS
---

# Issue: 打通 UI 真入口验证工具链、DSH 真实 TS 边界桥接与三套横向不变量测试矩阵

## 问题与期望结果

[2026-12-05-ui-ux-regression-prevention](../../research/2026-12-05-ui-ux-regression-prevention/README.md) 取证表明，在上一轮 `post-ux-escape-autopsy` 三卡落地后紧接爆发的 Wave 3（45 张 UI/UX 缺陷，含 `BUG-552`、`BUG-574` 两张 P0）中：

1. **工具链逆向锁死假 Stub**：`tools/backlog/prove-red.mjs` 硬编码只运行 `node --test --test-name-pattern`，导致 `.vitest.ts`（66 插件整机）与 `probes/e2e/dom-replay.mjs`（真 Chrome 390px 几何）无法作为 bug 卡的 `- 永久回归:`，Wave 3 46 张卡中有 43 张退回假 React/假 `ctx` `.spec.mjs`（`wholeClient=0`、`domReplay=0`）。
2. **手写 AST 边界检查盲区**：`tests/contracts/dsh-client-contracts.spec.mjs` 仅枚举 7 个服务的方法名/参数个数，漏掉 `conversation`/`sessions`/`workspaces`/`workspaceFiles`，也看不到 `PartialArguments`/`ToolResultNode.callTime`/`MarkdownLabels` 等嵌套类型形状；同时 `dshIcon` 在测试态静默返回 `null` 掩盖缺失图标。
3. **缺少跨消费面与全表面布局/键盘不变量**：缺乏直接由真实 `buildProjection()` 磁盘夹具喂给真实 React 的跨面一致性 Oracle；`dsh-whole-client.vitest.ts` 仅覆盖 3 个用例；`dom-replay.mjs` 只覆盖 4 个静态硬编码视图，未对 `SettingsTab` DshInput、`AskOptions` 键盘焦点/Escape 与 390px 分屏表面矩阵做系统扫描。

期望结果：先打通真入口验证工具链、真实 `vendor/dsh` TS 编译边界、三套横向不变量测试资产与 UI 变更前设计契约，让未来 UI/UX 改造在合入前被真接缝稳定拦住。

## 当前情况

- `tools/backlog/prove-red.mjs` 仅调用 `node --test --test-name-pattern`。
- `tests/contracts/dsh-client-contracts.spec.mjs` 无 `ts.createProgram` 对真实 `vendor/dsh` 复杂类型（`ToolResultNode` / `PartialArguments` / `MarkdownLabels` / `conversation`）的编译校验；`dshIcon` 在测试态静默返回 `null`。
- `tools/dev/hooks/pre-push` 未按改动路径触发 `pnpm test:page`。
- `probes/e2e/dom-replay.mjs` 无 `--only` 选择器与键盘焦点/多表面注册矩阵。

## 未决问题

- none（仓库负责人已拍板：保持 `.mjs` 源码并在 `checks/types/` 建真实 `vendor/dsh` TS 桥接、启用路径触发 `pre-push` `test:page`、冻结假 Stub 扩张）。

## 下一步

通过 `pnpm openspec:new ui-real-seam-tooling-and-invariant-oracles --issue 2026-12-05-ui-real-seam-tooling-and-invariant-oracles --conforms-to "cockpit/ui::Client uses DSH native primitives, brand identity, and accessible responsive layout"` 开立变更并按方案落地、独立子代理复核与归档。

## 方案与取舍

已排查 `openspec/rejected/{cockpit,repo}.md` 与 `openspec/triggers.md`：
- 遵守 `R-030`：保持全仓 `.mjs` 与增量类型检查，不搞全局 `strict` TS 大爆炸重构；在 `checks/types/` 用独立桥接声明文件把真实 `vendor/dsh` 类型喂给进程内 `ts.createProgram`。
- 遵守 `R-046` & `R-052`：不把 Chrome E2E 塞进 `pnpm test`；`cockpit-surface-parity.spec.mjs` 在进程内使用真实 `react` + `react-dom/server` 毫秒级执行，`dom-replay.mjs` 留在 `probes/e2e/` 并仅在触及前端/投影路径时于 `pre-push` 自动触发。
- 遵守 `R-053`：不放宽任何现有基线指标；`dshIcon` 严格检查仅提供显式测试开关 `setStrictPrimitivesCheck(true)`，保持生产默认安全降级。
- 未触碰 `vendor/dsh`（铁律只读）；不新增 `packages/bizsim-pack/` 对 `vendor/dsh` 的运行时导入（遵守 `host-boundary`）。

## 验收标准

- AC1: `tools/backlog/prove-red.mjs` 支持 `.spec.mjs`/`.e2e.mjs`、`*.vitest.ts` 与 `probes/e2e/dom-replay.mjs --only <view>` 三类回归执行器，且 `tests/checks/backlog/prove-red.test.mjs` 与 `probes/analyze/escape-rate.mjs` 通过验证。
- AC2: 在 `checks/types/` 下新增 `dsh-client-bridge.d.ts` + `tsconfig.client-bridge.json`，`tests/contracts/dsh-client-contracts.spec.mjs` 纳入 `conversation`/`sessions`/`workspaces`/`workspaceFiles` 并用进程内 `ts.createProgram` 验证正反类型边界；`packages/bizsim-pack/src/client/dsh-primitives.mjs` 提供 `setStrictPrimitivesCheck` 并在 `dsh-whole-client.vitest.ts` 启用。
- AC3: 在 `tests/contracts/` 新增进程内真实 React 横向矩阵 `cockpit-surface-parity.spec.mjs`（10 类真实 `buildProjection()` 磁盘夹具 × 全消费面不变量断言），并扩充 `tests/contracts/dsh-whole-client.vitest.ts` 覆盖只读/SessionMode/分屏去重/ExpertToolCard 真实契约/Settings 回滚与跨标签页协同旅程。
- AC4: `probes/e2e/dom-replay.mjs` 支持 `--only <view>` 与 `surfaceMatrix`（`390×820` & `1280×800` 下 `DshInput`、390px 布局及 `AskOptions` `Enter`/`Escape` 键盘焦点保真），`tools/dev/hooks/pre-push` 在触及 `client`/`cockpit` 时自动跑 `pnpm test:page`。
- AC5: `openspec/schemas/bizsim/templates/design.md` 与 `docs/engineering/testing.md` 更新 UI/UX 变更前核对清单与假 Stub 冻结政策；`pnpm verify --strict-warnings`、`pnpm test:coverage`、`pnpm test:client:whole`、`pnpm test:page`、`pnpm test:mutants` 与 `pnpm openspec:check` 全绿。

## Change map
- change_count: 1
- changes: ui-real-seam-tooling-and-invariant-oracles
- why_this_many: 工具链解阻、真实 DSH TS 边界校验、三套横向测试矩阵与 UI 变更前设计契约共同构成「真入口验证基础设施」同一闭合目标，其中仅 `dsh-primitives.mjs` 增加极薄的 `setStrictPrimitivesCheck` 测试开关（保持产品对外契约不变）。
- not_split_because: 工具链支持 Vitest/dom-replay 与扩充两套测试矩阵互为前置，拆成多卡会产生无法独立闭环证明的中间态。
- landing_order: 1. ui-real-seam-tooling-and-invariant-oracles

## 落地关联

- change: `ui-real-seam-tooling-and-invariant-oracles` (archived 2026-12-05)

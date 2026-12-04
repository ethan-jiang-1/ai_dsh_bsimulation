---
status: 已结
opened: 2026-12-05
type: Task
review: agent
reviewed: 2026-12-05
reviewer: subagent:5dbe9d7c
review_note: APPROVE by subagent:5dbe9d7c; AC1: tests/contracts/dsh-client-contracts.spec.mjs; AC2: tests/contracts/dsh-whole-client.vitest.ts; AC3: tools/dev/hooks/pre-push; AC4: probes/e2e/dom-replay.mjs + tests/checks/e2e/dom-replay-geometry.test.mjs; AC5: docs/engineering/testing.md + tests/contracts/README.md + tests/checks/README.md + checks/test/suite-census.json
---

# Issue: DSH real-boundary client contracts, whole-client interaction journeys, and 390px geometry guard

## 问题与期望结果

近 10 天 `packages/bizsim-pack/src/client/` 扩张 +138%（3,220 → 7,650 行），随后在 12-04 ~ 12-05 集中暴露 10 张 DSH 宿主/客户端契约失配缺陷（`BUG-425` P0、`BUG-458` P0、`BUG-546`、`BUG-547`、`BUG-435`、`BUG-478`、`BUG-503` 等）与 21 张 UI/UX 交互/状态/窄屏几何缺陷（`BUG-433`、`BUG-434`、`BUG-481`、`BUG-515`、`BUG-516` 等）。实证根因见 [post-ux-escape-autopsy.md](../../research/2026-12-05-post-ux-escape-autopsy/post-ux-escape-autopsy.md)：

1. **假 Stub + 静默 `typeof` + `--noImplicitAny false` 三重假绿陷阱**：`tests/contracts/` 下 14 套客户端测试中有 7 套自造假 `ctx`、6 套自造假 `React`，验证作者脑中的假 DSH API（如不存在的 `layout.openMainPanel`、单参 `inputActions.insertText`、不存在的 `IconAlertCircleOutlineRegular`）。
2. **整机测试只是 1 个挂载冒烟且脱离本地防线**：`tests/contracts/dsh-whole-client.vitest.ts` 仅有 1 个 `it(...)` 用例，且未纳入 `tools/dev/hooks/pre-push`，历史 538 张缺陷中 `wholeClient=0`。
3. **窄屏真实输入区几何无自动门禁**：`probes/e2e/dom-replay.mjs` 仅渲染孤立 `505px` 简报容器，未覆盖 `390px` 真实组合器工具栏与弹出菜单。

期望结果：把客户端/宿主跨 DSH 边界的真实接口校验、核心 UI/UX 交互旅程与 `390px` 窄屏零溢出/零重叠几何检查固化到低成本确定性防线中，使同类回归在提交/推送前直接变红。

## 当前情况

- `checks/gates/static-shapes.mjs` 对全仓跑 `tsc --allowJs --checkJs --noImplicitAny false --types node`，不校对 `vendor/dsh` 导出与方法签名。
- `tests/contracts/dsh-whole-client.vitest.ts` 仅验证 Hero 品牌、中英文切换、点一次左侧 `Cases` 与 dispose/remount，未覆盖 Quickstart、`/bizsim cases`、`/pace` 未水合保护、`ImportFolderEntry`、`ExpertToolCard` 与 `WhatIfLab` 跨案切换。
- `tools/dev/hooks/pre-push` 仅跑 `pnpm verify`、`pnpm test:coverage`、`pnpm test:mutants`，未运行 `pnpm test:client:whole`。
- `probes/e2e/dom-replay.mjs` 只检查 `doc`、`settings` 与 `studioNarrow`（505px），没有 `composerNarrow390` 几何断言。

## 未决问题

- none（项目负责人已基于 `openspec/rejected/`、`vendor/dsh` 真实源码与研究实证定调方案）。

## 下一步

通过 `pnpm openspec:new dsh-real-boundary-and-ui-interaction-guards --issue 2026-12-05-dsh-real-boundary-and-ui-interaction-guards --no-spec` 开变更，按下方计划落地、独立子代理复核并归档收结。

## 方案与取舍

已排查 `openspec/rejected/{cockpit,repo,platform}.md` 与 `openspec/triggers.md`：
- 遵守 `R-041`（保留 `ctx.get(...)` 可选服务解析，不把可选服务塞进顶层 `inject`）；
- 遵守 `R-030`（不做全仓 `--noImplicitAny true` 大爆炸重构，而是在独立契约测试里精准针对跨 DSH 边界校验真实 `vendor/dsh` 导出与方法签名）；
- 遵守 `R-052`（保持 `.spec.mjs` 进程内毫秒级、`dsh-whole-client.vitest.ts` 在 `test:client:whole`、`dom-replay.mjs` 在 `probes/e2e/`）；
- 遵守 `R-053`（保持 `verify:fast` 快速提交，把 ~5s 的 `pnpm test:client:whole` 纳入 `tools/dev/hooks/pre-push`）；
- 未命中活跃触发器（`T-029..T-031` 均属上游 DSH 能力等待项，不冲突）。

实施计划：
1. **在 `tests/contracts/` 新增 `dsh-client-contracts.spec.mjs`**（使用根目录已有 `typescript` AST 静态解析真实 `vendor/dsh/packages/client/*` 与 `packages/bizsim-pack/src/client/**` + `src/index.js`，零新依赖、零 CSS loader 冲突、不触碰 `vendor/dsh`）：
   - 校验 `src/client/**` 中全部 `dshIcon('...')` 与 `PRIMITIVES.<Name>` 访问均存在于 `vendor/dsh/packages/client/ui-primitives/src/` 真实导出集合；
   - 校验 `src/client/**` 中跨 DSH 服务调用（`layout.*`、`inputActions.*` 含 `insertText` 必传 2 参、`sidebarRight.*`、`sidebarRightTabs.*`、`uiWorkspace.*`、`commandUi.*`、`shortcuts.*`）的方法名与实参个数匹配真实 `vendor/dsh` 接口定义；
   - 校验宿主 `Config` schema（`packages/bizsim-pack/src/index.js`）接受真实 DSH `credentials` 与 `defaultWorkspace` 配置形态；
   - 附带针对本套校验器自身的负例（注入不存在的图标名、不存在的 `layout.openMainPanel`、单参 `insertText` 时明确报红）。
2. **扩充 `tests/contracts/dsh-whole-client.vitest.ts`** 为多旅程 66 插件真实 DSH 交互回归矩阵：
   - 保留原有 66 插件启动、中英文切换、侧栏 `Cases` 与 dispose/remount 测试；
   - 新增交互旅程：点击 Quickstart「View sample brief」与触发 `/bizsim cases` 切到 `Cases` 主面板（真实 `ctx.layout.selectPanel`）；
   - 新增交互旅程：`ImportFolderEntry` 走真实 DSH `InputFacade`（`captureInsertion` + `insertText(text, span)`），并验证收起 `QuickstartDock` 后文件夹导入反馈依然可见；
   - 新增交互旅程：`/pace` 在设置尚未水合前不覆写 `evidence`/`output`；
   - 新增交互旅程：`ExpertToolCard` 四角色真实 DSH 图标渲染 + 点击「打开产物」按 `runPath` 解析；
   - 新增交互旅程：`WhatIfLab` 调节滑块后切换 `runPath` 彻底重置 `overrides` 与 KPI，且缺 `readiness` 的残缺 projection 渲染零崩溃。
3. **接入 `tools/dev/hooks/pre-push`**：在 `test:mutants` 之后执行 `pnpm test:client:whole`（约 5s）。
4. **升级 `probes/e2e/dom-replay.mjs`**：在同一单 Chrome 实例内新增 `composerNarrow390` 检查（`390×820` 视口挂载真实 `QuickstartDock` + `ImportFolderEntry` + `SettingsEntry` + 展开的 `.bsim-pace-menu`），程序化断言零横向溢出（`scrollWidth <= clientWidth`）、所有可见工具栏按钮两两零重叠、展开菜单完全落在 `[0, 390]` 视口内，并在 `tests/checks/e2e/` 补充负例证明重叠/溢出会被检出。
5. **同步 `docs/engineering/testing.md` 与 `tests/contracts/README.md`**：明确禁止为新 UI/UX 变更自造假 `layout`/`inputActions`/`PRIMITIVES` stub，规定跨 DSH 槽位与交互回归默认落入 `dsh-whole-client.vitest.ts`。

## 验收标准

- AC1: `tests/contracts/` 新增 `dsh-client-contracts.spec.mjs` 并全绿，且包含针对不存在的 DSH 图标名、不存在的 `layout.openMainPanel`、单参 `inputActions.insertText` 与非法 `Config` 形态的显式负例。
- AC2: `tests/contracts/dsh-whole-client.vitest.ts` 覆盖 Quickstart/斜杠命令切 `Cases`、真实 `InputFacade` 文件夹导入与收起后反馈、`/pace` 水合保护、`ExpertToolCard` 四角色与 `runPath` 打开产物、`WhatIfLab` 跨案切换重置及残缺 `readiness` 降级，且 `pnpm test:client:whole` 全绿。
- AC3: `tools/dev/hooks/pre-push` 调用 `pnpm test:client:whole`。
- AC4: `probes/e2e/dom-replay.mjs` 含 `composerNarrow390` 零溢出、两两按钮零重叠与弹层视口内断言，`pnpm test:page` 全绿且 `tests/checks/e2e/` 含已知坏例负测。
- AC5: `docs/engineering/testing.md`、`tests/contracts/README.md` 与 `checks/test/suite-census.json` 同步更新，`pnpm verify:fast` 与 `pnpm test:spec` 全绿。

## Change map
- change_count: 1
- changes: dsh-real-boundary-and-ui-interaction-guards
- why_this_many: 全部改动均属测试资产、浏览器探针与本地 hook/工程文档（`skip_specs: true`，不改产品源码），围绕「客户端/宿主 DSH 真实边界与 UI 交互防线」单一目标原子交付。
- not_split_because: 静态 DSH 边界校验、66 插件整机交互旅程与 390px 几何检查共同构成 UI/UX 真实防线闭环，拆分不会产生独立可验证的外部能力边界。
- landing_order: 1. dsh-real-boundary-and-ui-interaction-guards

## 落地关联

- change: `dsh-real-boundary-and-ui-interaction-guards` (archived 2026-12-05)

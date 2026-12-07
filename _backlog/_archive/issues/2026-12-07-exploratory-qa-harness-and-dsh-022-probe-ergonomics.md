---
status: 已结
opened: 2026-12-07
type: Task
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: AC1: probes/e2e/cdp-harness.mjs + tests/checks/e2e/cdp-harness.test.mjs; AC2: tests/fixtures/page/session.v4.jsonl.zstd + tests/checks/e2e/page-fixture.test.mjs + pnpm test:page:dsh; AC3: probes/e2e/dom-replay.mjs + tests/checks/e2e/dom-replay-geometry.test.mjs + pnpm test:page; AC4: probes/e2e/inspector-dump.mjs + tests/checks/e2e/inspector-dump.test.mjs + live --inspector dump; AC5: tests/contracts/dsh-whole-client.vitest.ts + pnpm test:client:whole
---

# Issue: Exploratory QA harness ergonomics: reusable CDP driver, DSH 0.2.2 live fixture, inspector dump, and geometric alignment oracles

## 问题与期望结果

在基于 DSH `0.2.2-rc.5` 新引入的探针与测试底座（`host/trace-log.mjs`、`dsh-whole-client.vitest.ts`、`gui.sh --inspector`、相对路由）开展第二轮 RE-03 探索性 UI/UX 测试（产出 `BUG-618`–`BUG-629`）时，底层能力（宿主结构化日志 `bizsim-host.jsonl`、`TestClient` 整客户端挂载、`gui.sh --check --inspector`）工作稳定，但在**面向自由探索的顺滑度与 Oracle 捕获率**上暴露出 5 项具体短板：

1. **缺少可复用的探索用 CDP Driver**：现有 `probes/e2e/dom-replay.mjs` 与 `probes/e2e/dsh-page.mjs` 是写死剧本的验收脚本；做自由探索（切换 8 语言、多视口截图、连点 Cases 并核对磁盘 `workspace.json`/`_run-settings.json`/`bizsim-host.jsonl`）时每次都要重写 300+ 行样板（起隔离 DSH、找空闲端口、关闭首启「预览版说明」弹窗、取鉴权 Cookie、连 CDP、回收子进程）。
2. **页面夹具 `tests/fixtures/page/session.v4.jsonl.zstd` 在 DSH 0.2.2 下无法通过 `sessionQuery.observeSession` 冷观察**：复用该夹具做休眠会话探索时返回 `no-run`（易误判为 P0；`dsh-page.mjs:148` 也因此被迫 `--no-session-click` 绕开），导致探索脚本难以开箱即落在“非空白、带对话头 + `SessionHeaderChip` + `Decision Desk` 视图 Tab”的完整 live session 上。
3. **`--inspector` 缺少程序化快照消费入口**：`gui.sh --inspector` 已能顺利挂载 `@deepseek-ai/dsh-experimental-inspector-profile`，但没有命令行/脚本接口将 Cordis 插件树、slot 挂载表、服务就绪态与统计导成 JSON 给探索脚本或 `probe:dev-incident` 做自动 Oracle。
4. **`probes/e2e/dom-replay.mjs` 布局门禁偏宽导致同列对齐假绿**：`pnpm test:page` 在 390px 与 1280px 仅断言水平滚动条未溢出，未校验 `conversation.input.dock` 槽位（`.bsim-intake-strip` / `.bsim-dock`）与正下方 `[data-composer-card]` 的左右边缘对齐（漏掉了 `BUG-628` 的 32px 撞边/外溢回归），也未系统校验所有打开 popover/menu 的左右视口边界。
5. **`dsh-whole-client.vitest.ts` 缺少 DSH 0.2.2 迁移风险常驻矩阵**：当前整客户端用例主要测 `zh`/`en` 与热缓存路径，未把 DSH 0.2.2 新增的 6 种内置语言（`ja`/`es`/`fr`/`de`/`ru`/`pt`）、冷缓存单字段写入、以及宿主权限拒绝态（`access: () => false`）纳入标准参数化矩阵。

期望结果：补齐这 5 项工程能力，使后续每次 DSH 升级或 UI 改版后的 RE-03 探索测试都能“10 行脚本开跑、自动产出 DOM 几何 + 磁盘状态 + 宿主日志 + inspector 快照四合一 Oracle”，并消除 `dom-replay` 对齐假绿与旧夹具假阳性。

## 当前情况

- 已生效且实战表现优秀的底座：
  - `packages/bizsim-pack/src/host/trace-log.mjs`（`<home>/logs/bizsim-host.jsonl`）：本轮实战中直接通过 `session.link.pending` 实锤 `BUG-621`，并快速区分 DSH 自身关闭日志与 BizSim 缺陷。
  - `tests/contracts/dsh-whole-client.vitest.ts`（`pnpm test:client:whole`）：秒级挂载真实 DSH 0.2.2 客户端插件树，适合沉淀永久回归。
  - `tools/dev/gui.sh --check --inspector`：启动链与 overlay 预检干净稳定。
- 历史盘点核对（基于 `5cb56551` = `2026-12-07-dsh-022-dev-tooling-and-detective-tests` 与 `2026-10-28-p3a-page-fixture`）：
  - `5cb56551` 已落地 `gui.sh --inspector` 开关、`dom-replay.mjs` 的 `elementFromPoint` 遮挡检测与 `surfaceMatrixReplay`、以及 `dsh-whole-client.vitest.ts` 的 `access: () => false` 启动冒烟和 Settings `DeveloperToolsRow` 8 语隐藏矩阵；
  - 仍存在 5 项具体缺口待本次关闭：1) `probes/e2e/` 共享 `cdp-harness` 探索驱动尚未抽取；2) `tests/fixtures/page/session.v4.jsonl.zstd` 为 0.2.1 遗留夹具（`scanLog` 实测因未脱敏 `session-9f840692-...` delivery marker 触发 `SessionFormatError: current-generation delivery marker names the wrong Session`，且中间切换了 `standard` preset）；3) 缺少 `--inspector` 程序化 JSON 快照导出 CLI；4) `dom-replay.mjs` 缺少真实 0.2.2 `--dsh-composer-side-clearance` 下的 `evaluateDockAlignment` 与 `evaluatePopoverBounds`；5) `dsh-whole-client.vitest.ts` 缺少 BizSim 8 语 `syncLocale` + 零 key 泄漏矩阵、冷缓存 `/pace` 与 `SettingsEntry` 单字段/500 拒绝矩阵及 `access: () => false` 下 Cases/BizSim 交互回归。

## 未决问题

1. **已定**：共享 CDP 驱动放在 `probes/e2e/`（新增共享库 `cdp-harness`，无 `#!` shebang，遵循 `docs/engineering/surfaces.md`“流水线 helper 与消费者共处、不新增顶层 `probes/lib/` 组”规则），保持 `dom-replay.mjs` / `page-replay.mjs` 稳定并共享纯几何评估与四合一 Oracle 能力。
2. **已定**：在 `probes/e2e/` 新增 `inspector-dump` 探针（`pnpm probe:inspector`），只消费 DSH `0.2.2` 原生 Inspector HTTP/CDP 端点（`/api/experimental-inspector/bootstrap`、`/inspector/devtools/cdp`、`/json/list`、`DSHInspector.getSources`、`DSHInspector.getCordisTree`），零修改 `vendor/dsh/`（`R-001`）。
3. **已定**：用真实无密钥 DSH `0.2.2-rc.5` 进程重新生成 `tests/fixtures/page/session.v4.jsonl.zstd` 与 `tests/fixtures/page/session-cache.json`，以 DSH 0.2.2 原生 `assertReleasedV4Relationships` 在 `tests/checks/e2e/` 锁定，并实测重启后冷观察 `GET /bizsim/projection?session=session-p3a` 与 `pnpm test:page:dsh`。

## 下一步

1. 通过单一 `skip_specs: true` OpenSpec 变更 `exploratory-qa-harness-and-022-oracles` 按先红后绿一次交付 AC1–AC5 并验证归档。

## 方案与取舍

- 排查禁区：`R-001`（严禁改动 `vendor/dsh/`）、`R-042`（测试/客户端不靠模拟点击内部按钮绕过公共服务）、`R-046`（`pnpm test` 离线主套件不得依赖实时 Chrome，CDP 探针必须留在 `probes/` 且为显式命令）、`R-051`（保持 `probes/` 唯一面与组表分类，不擅建未分类目录）。
- 取舍：
  - **CDP Driver 留在 `probes/e2e/` 而非 `tests/` 或新建 `probes/lib/`**：严格遵守 `R-046` 与 `docs/engineering/surfaces.md`（pipeline helper 与消费者共处），离线回归仍由 `TestClient`（`dsh-whole-client.vitest.ts`）与无头单测承担，实时浏览器只放探针与页面回放层。
  - **黄金夹具由真实 DSH 0.2.2 进程生成**：绝不手改 JSONL 事件序列，从源头保证 `sessionQuery.observeSession` 与 `assertReleasedV4Relationships` 100% 兼容。
  - **几何 Oracle 断言相对关系而非像素硬编码**：断言 `Math.abs(dockRect.left - composerRect.left) <= 2` 与 `popoverRect.left >= 4 && popoverRect.right <= innerWidth - 4`，不绑死具体像素值，防止 DSH 主题微调造成脆断。

## Change map

- change_count: 1
- changes: exploratory-qa-harness-and-022-oracles
- why_this_many: 5 项均属于仓级探索测试工具、探针、页面夹具与整客户端测试矩阵强化（零 `packages/bizsim-pack/**` 发包代码改动，单一 `skip_specs: true` OpenSpec 变更即可原子验证与收口）。
- not_split_because: 遵循 R-049 与单变更承载原则，不按文件/子模块拆分变更工厂。
- landing_order: 1) exploratory-qa-harness-and-022-oracles

## 验收标准

- [x] AC1: 在 `probes/e2e/cdp-harness.mjs` 落地共享 CDP 驱动模块，封装隔离 DSH 启动（`--port 0`）、自动关闭首启 Preview Notice、Cookie 鉴权请求、视口切换与四合一 Oracle 快照（DOM 几何 + `bizsim-host.jsonl` + `workspace.json` + `_run-settings.json` + 可选 inspector），并由 `tests/checks/e2e/cdp-harness.test.mjs` 锁定。
- [x] AC2: `tests/fixtures/page/session.v4.jsonl.zstd` 与 `tests/fixtures/page/session-cache.json` 由真实 DSH `0.2.2-rc.5` 无密钥进程重新生成，通过 DSH 0.2.2 `assertReleasedV4Relationships`（`tests/checks/e2e/page-fixture.test.mjs`），重启后冷观察 `GET /bizsim/projection?session=session-p3a` 返回完整 projection（非 `no-run`），且 `pnpm test:page:dsh` 全绿。
- [x] AC3: `probes/e2e/dom-replay.mjs` 增补 `evaluateDockAlignment` 与 `evaluatePopoverBounds`，在真实 0.2.2 `--dsh-composer-side-clearance` 容器下验证 `.bsim-intake-strip` / `.bsim-dock` 与 `[data-composer-card]` 对齐及弹窗视口边界，回退 `BUG-628` 样式先红后绿，并由 `tests/checks/e2e/dom-replay-geometry.test.mjs` 锁定。
- [x] AC4: 在 `probes/e2e/inspector-dump.mjs` 新增 `inspector-dump`（`pnpm probe:inspector`）通过 DSH 0.2.2 原生 Inspector CDP（`DSHInspector.getSources` / `DSHInspector.getCordisTree`）输出脱敏结构化 JSON 快照，并由 `tests/checks/e2e/inspector-dump.test.mjs` 与真机 `--inspector` 实跑验证。
- [x] AC5: `tests/contracts/dsh-whole-client.vitest.ts` 补齐 DSH 0.2.2 全 8 语 `syncLocale` 与零 key 泄漏矩阵、冷缓存 `/pace` 与 `SettingsEntry` 单字段写入/500 拒绝矩阵，以及 `access: () => false` 下 Cases/BizSim 交互回归，`pnpm test:client:whole` 全绿。

## 落地关联

- change: `exploratory-qa-harness-and-022-oracles` (archived 2026-12-07)
- AC1: `probes/e2e/cdp-harness.mjs` + `tests/checks/e2e/cdp-harness.test.mjs`
- AC2: `tests/fixtures/page/session.v4.jsonl.zstd` + `tests/fixtures/page/session-cache.json` + `probes/e2e/dsh-page.mjs` + `tests/checks/e2e/page-fixture.test.mjs`
- AC3: `probes/e2e/dom-replay.mjs` + `tests/checks/e2e/dom-replay-geometry.test.mjs`
- AC4: `probes/e2e/inspector-dump.mjs` + `package.json` (`probe:inspector`) + `tests/checks/e2e/inspector-dump.test.mjs`
- AC5: `tests/contracts/dsh-whole-client.vitest.ts`

---
status: 推敲中
opened: 2026-12-07
type: Task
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
- 5 项待改进点均在本轮（2026-12-07）真实 DSH `0.2.2-rc.5` + Chrome 探索测试中实测暴露，目前尚未排入实施变更。

## 未决问题

1. 共享 CDP Driver（`probes/lib/ 共享 CDP harness`）应否同时重构 `probes/e2e/dom-replay.mjs` / `page-replay.mjs` 复用同一套起服与 Preview Notice 处理逻辑，还是先作为独立 helper 供探索脚本与新探针使用？
2. `probe:inspector` 应走 HTTP 端点拉取还是通过 CDP evaluate 读取 inspector 暴露的状态，才能在不碰 `vendor/dsh/`（`R-001`）的前提下最稳？
3. 刷新 `tests/fixtures/page/session.v4.jsonl.zstd` 时是否需要同步更新 `tests/fixtures/page/session-cache.json` 并验证 `pnpm test:page:dsh` 全绿？

## 下一步

1. 先定性各改进项的切片边界与是否分 1–2 个 OpenSpec change 落地（例如：切片 1 刷新 0.2.2 黄金夹具 + 加强 `dom-replay` 几何对齐断言；切片 2 抽 `probes/lib/ 共享 CDP harness` + `probe:inspector` 快照）。
2. 补齐 `## Change map` 后推进至 `待落地` 并按 `openspec:new` 实施。

## 方案与取舍

- 排查禁区：`R-001`（严禁改动 `vendor/dsh/`）、`R-042`（测试/客户端不靠模拟点击内部按钮绕过公共服务）、`R-046`（`pnpm test` 离线主套件不得依赖实时 Chrome，CDP 探针必须留在 `probes/` 且为显式命令）。
- 取舍：
  - **CDP Driver 留在 `probes/lib/` 而非 `tests/`**：严格遵守 `R-046`，离线回归仍由 `TestClient`（`dsh-whole-client.vitest.ts`）与无头单测承担，实时浏览器只放探针与页面回放层。
  - **黄金夹具由真实 DSH 0.2.2 进程生成**：绝不手改 JSONL 事件序列，从源头保证 `sessionQuery.observeSession` 100% 兼容。
  - **几何 Oracle 断言相对关系而非像素硬编码**：断言 `Math.abs(dockRect.left - composerRect.left) <= 2` 与 `popoverRect.left >= 4 && popoverRect.right <= innerWidth - 4`，不绑死具体像素值，防止 DSH 主题微调造成脆断。

## 验收标准

- [ ] `probes/lib/ 共享 CDP harness` 封装隔离 DSH 启动、自动处理首启 Preview Notice、鉴权请求、视口切换与四合一 Oracle 快照（DOM 几何 + `bizsim-host.jsonl` + `workspace.json` + `_run-settings.json`），探索脚本无需重复 300+ 行样板。
- [ ] `tests/fixtures/page/session.v4.jsonl.zstd` 刷新为 DSH 0.2.2 现生非空会话，经重启后 `GET /bizsim/projection?session=<id>` 与 `sessionQuery.observeSession` 实测返回完整 projection（非 `no-run`），`pnpm test:page:dsh` 通过。
- [ ] `probes/e2e/dom-replay.mjs` 增补同列对齐与 popover 视口边界不变量，并在回退 `BUG-628` 样式时可先红后绿。
- [ ] 提供一键抓取 `--inspector` 运行时状态快照的探针能力（或集成进 `probe:dev-incident`），输出结构化 JSON 报告。
- [ ] `tests/contracts/dsh-whole-client.vitest.ts` 覆盖 DSH 0.2.2 8 语言矩阵、冷缓存写入与 `access: () => false` 拒绝态。

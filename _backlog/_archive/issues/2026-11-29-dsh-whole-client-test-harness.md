---
status: 已结
opened: 2026-11-29
type: Task
review: skipped
reviewed: 2026-11-29
reviewer: agent
review_note: direct change_count=0: pnpm test:client:whole (6.36s, 66 plugins, RemoteMock zero unmatched), CI job in .github/workflows/release-canary.yml, single-Chrome probes/e2e/dom-replay.mjs (1.43s warm), noPageErrors+noSseWarnings in probes/e2e/dsh-page.mjs, pnpm verify 21/21 + pnpm test:coverage PASS
---

# Issue: 落地 DSH TestClient.start 66 插件整机客户端测试并收敛浏览器探针

## 问题与期望结果

上游实证研究：[test-asset-rationality-and-dsh-native](../../research/2026-11-29-test-asset-rationality-and-dsh-native/README.md)（[Spike 1 实测](../../research/2026-11-29-test-asset-rationality-and-dsh-native/2026-11-29-dsh-spikes-and-owner-plan.md)）。

当前客户端侧测试存在两个核心结构短板：
1. **缺少零浏览器的 DSH 整机客户端集成层**：现有 12 个 `hooksRuntime` 假 React 套件（8,484 行）全靠手写假 `ctx`（假 `sidebarRight`、假 `uiWorkspace`、假 `locale`），无法捕获「上游 DSH 改动宿主服务生命周期导致 BizSim 侧栏/案件页断链」的真实跨插件回归；此前只能靠缓慢脆弱的真浏览器页面测试兜底。
2. **浏览器探针成本偏高且确定性绊线不齐**：CI 必跑的 `probes/e2e/dom-replay.mjs` 串行拉起 **3 次独立 Chrome 进程**（doc / settings / studioNarrow，6.17s），在 macOS 上已观测过一次 `Teardown watchdog expired` 偶发抖动；同时 `probes/e2e/dsh-page.mjs` 缺少 `pageerror` 与 SSE 断连警告拦截绊线，且 `probes/e2e/` 下多个重叠探针职责未清晰标注。

期望结果：
- 复用工作区已有 `vendor/dsh/node_modules/.bin/vitest` + `@deepseek-ai/dsh-client-test-runtime` (`TestClient.start`) + `@deepseek-ai/dsh-remote-mock`（**零修改 `vendor/dsh`、零新增 npm 依赖**），落地 1 条极薄的整机客户端测试入口（`pnpm test:client:whole`），~5 秒内在 jsdom 中跑通 **66 个真实 DSH Web 插件 + BizSim 客户端** 的整机装配、交互、`mock.assertNoUnmatched()` 与 `dispose()` 零泄漏，并接入 CI；
- 合并 `probes/e2e/dom-replay.mjs` 的 3 次独立 Chrome 启动为单次 Chrome 执行（压低耗时与 macOS teardown 抖动面），为 `probes/e2e/dsh-page.mjs` 补齐 `pageerror` / SSE 断连告警绊线，并在 `probes/e2e/README.md` 明确各探索探针的定位与主推入口。

## 当前情况

- 依赖顺序：**顺位 3 / 4**（独立于 E2E 瘦身，建议在顺位 1–2 之后落地）。
- Spike 1 已实证：`TestClient.start` + `RemoteMock` + `ClientRoster.of(...)` 整机拉起 66 个真实 DSH Web 插件 + `createClient(React)` 仅 **4.42s**（Vitest 总耗时 5.32s），真实渲染 `"BizSimNew SessionCasesWorkspaces..."`、真实 `locale` 返回 `"Decision brief"`、`unmatched: []`、`dispose()` 后样式零泄漏。
- 重要约束：`checks/test/lanes.mjs` 与 `checks/gates/surface.mjs` 严格审计 `tests/`、`checks/`、`probes/` 下的文件命名与表面归属，Vitest 整机配置与测试文件的位置/命名必须严格遵守现有表面规则（不破坏 `suite-discovery.test.mjs` 与 `surface.test.mjs`）。

## 未决问题

无（Spike 1 已实证技术细节；文件放置只需按 `checks/gates/surface.mjs` 与 `checks/test/lanes.mjs` 约定避开 `node --test` 自动发现孤儿校验即可）。

## 下一步

先读 `checks/test/lanes.mjs` 与 `checks/gates/surface.mjs` 确认整机 Vitest 配置与测试文件的合法落点，落地 `pnpm test:client:whole` 并接入 CI，随后优化 `dom-replay.mjs` 与 `dsh-page.mjs`。

## 方案与取舍

### 1. 落地极薄的 Whole-Client 整机测试轨（复用 `vendor/dsh` 现成 Vitest）
- 保持 `node --test` 为全仓主干单 Runner，**不迁移现有 206 个套件**，**不推倒重写 12 个旧 `hooksRuntime` 套件**（仅在 `docs/engineering/testing.md` 保持冻结增量策略）。
- 核对 `checks/test/lanes.mjs`（如何发现 `tests/` 下的文件）与 `checks/gates/surface.mjs`（`checks/` vs `probes/` 表面归属），将整机 Vitest 配置文件（如放在 `checks/test/` 下）与整机测试套件（放在不会触发 `lanes.mjs` orphan 报错的位置，或显式注册/归类）干净落地，并暴露 `package.json` 脚本 `test:client:whole`。
- 整机测试套件至少覆盖 4 个真跨插件场景：
  1. **66 插件真实装配与 4 项禁用 Chrome 验证**：从真实 `packages/bizsim-pack/cordis.patch.yml` 与 `package.json` 动态推导禁用行与 `inject` 列表（不手抄影子列表！），断言真实挂载后 `ui-plugin-manager` / `ui-schedule` / `entry-customization` / `ui-sidebar-terminal` 确实不在 roster 与 DOM 中；
  2. **真实 `locale` 切换与双语渲染**：通过真实 `ctx.locale` 在 `en` ↔ `zh` 间切换，断言 DOM 实时响应且无未解析 key；
  3. **真实 `Cases` 导航与跨服务协作**：点击真实侧栏 `Cases` 入口渲染案件列表（stub `/bizsim/*` HTTP），验证真实 `ctx.uiWorkspace` / `ctx.sidebarRight` / `ctx.sessions` 协同不抛错、不触发未声明 `RemoteMock` 调用（`mock.assertNoUnmatched()`）；
  4. **整机 `dispose()` 零泄漏**：卸载后注入的 `<style>` 标签全部清理，重复挂载干净。
- 将 `pnpm test:client:whole` 接入 `.github/workflows/release-canary.yml`（例如并入 `dom-smoke` 或独立快速 job，Linux 耗时 < 10s）。

### 2. 收敛浏览器探针与补齐确定性绊线
- **`probes/e2e/dom-replay.mjs`**：将当前的 3 次串行 `spawnSync(chromeBin, ...)`（主决策页、settings 入口、studioNarrow 505px 窄栏）整合为更少进程启动（例如在单次 `--dump-dom` 或共享 Chrome 进程内完成 3 个检查面，或复用单实例 CDP），保住原有全部断言项（`doc`、`settings`、`studioNarrow`、`noPageErrors`、`zeroHorizontalOverflow`、`onlyScalarSensSvg`）并实测通过 `pnpm test:page`；
- **`probes/e2e/dsh-page.mjs`**：补齐 `pageerror` 与客户端 SSE 断连/重同步 console warning 拦截绊线（兑现 `docs/engineering/testing.md` 规则 3）；
- **`probes/e2e/README.md`**：增加简明角色表，区分「CI 阻断门禁（`dom-replay.mjs`）」「手动真页门禁（`dsh-page.mjs`）」与「按需探索探针（`journey.mjs` / `page-replay.mjs` / `cockpit-shot.mjs` / `session.mjs`）」，避免新人误把探索脚本接进门禁。

### 3. 防偏航护栏（`/goal` 执行纪律）
- **严禁编辑 `vendor/dsh/`**，**严禁在根 `package.json` 添加重型新依赖**（必须直接复用 `vendor/dsh` 工作区已有 `vitest` 与 `jsdom`）；
- 先读 `tests/checks/test/suite-discovery.test.mjs`、`tests/checks/gates/surface.test.mjs`、`tests/checks/e2e/`，确认新增文件不触发任何 orphan / surface / dependency-direction 门禁报错；
- 如修改了 `dom-replay.mjs` 输出字段，确认 `tests/checks/e2e/` 下相关契约测试全绿；
- 更新 `docs/engineering/testing.md`（若 `test:client:whole` 成为正式命令）并确保 `docs-links`、`doc-maps`、`terms` 全绿。

## 验收标准

- **AC1（66 插件整机测试落地）**：`pnpm test:client:whole` 在 10 秒内通过，零浏览器、零后端进程，真实跑通 66 插件装配、禁用 4 行 Chrome 验证、真实 `locale` 切换、真实 `Cases`/侧栏联动、`mock.assertNoUnmatched()` 与 `dispose()` 零样式泄漏，且未改动 `vendor/dsh/`。
- **AC2（CI 接线）**：`.github/workflows/release-canary.yml` 已接入 `pnpm test:client:whole`。
- **AC3（浏览器探针提速与绊线）**：`pnpm test:page`（`probes/e2e/dom-replay.mjs`）保留全部 3 个检查面断言且减少 Chrome 进程启动次数、实测稳定通过；`probes/e2e/dsh-page.mjs` 具备 `pageerror` 与 SSE 断连告警绊线；`probes/e2e/README.md` 明确探针分层。
- **AC4（零回归全门禁）**：`pnpm verify`（21/21，含 `surface`、`vendor`、`doc-maps`）、`pnpm test`、`pnpm test:coverage`、`pnpm openspec:check`、`pnpm typecheck` 全部通过。
- **AC5（收口规范）**：工作树干净，本卡通过 `pnpm backlog:move` 归档为 `已结` 且逐项核销 `AC1..AC5`。

## Change map
- change_count: 0
- changes: none
- why_this_many: direct: adds whole-client Vitest harness and hardens browser probes with zero product runtime contract change
- not_split_because: whole-client harness and browser-probe hardening are two halves of the same client-UI verification layer (promote fast whole-client, slim real browser)
- landing_order: 3 of 4 (after Cards 1–2)

## 落地关联

- AC1: 新增 `checks/test/whole-client.vitest.config.ts`、`checks/test/run-whole-client.mjs`、`tests/contracts/dsh-whole-client.vitest.ts` 与 `package.json` 脚本 `pnpm test:client:whole`（复用 `vendor/dsh/node_modules/.bin/vitest`，零改动 `vendor/dsh/`、零新增根依赖），实测 6.36s（< 10s）零浏览器跑通 66 插件动态装配（从 `packages/bizsim-pack/cordis.patch.yml` 推导 4 项禁用 Chrome）、`ctx.locale` `en`/`zh` 实时切换、侧栏 `Cases` 点击渲染 `.bsim-case`、`RemoteMock.assertNoUnmatched()` 及 `dispose()` 零样式泄漏（并登记 `tests/contracts/README.md` 与 `docs/engineering/testing.md`，commit `837d5c2a`）
- AC2: `.github/workflows/release-canary.yml` 已接入独立 `whole-client` CI job 运行 `pnpm test:client:whole`
- AC3: `probes/e2e/dom-replay.mjs` 合并 3 次串行 Chrome 启动为单次 CDP 会话（`chromeSpawns: 1`，warm `pnpm test:page` 从 6.17s 降至 1.43s），保留 `doc`/`settings`/`studioNarrow` 全量检查并补齐 `noPageErrors`；`probes/e2e/page-replay.mjs` 与 `probes/e2e/dsh-page.mjs` 补齐 `noPageErrors` / `noSseWarnings` 绊线（配 `tests/checks/e2e/probe-report.test.mjs`）；`probes/e2e/README.md` 新增探针分层表
- AC4: `pnpm verify`（21/21 PASS）、`pnpm test:coverage`（207 suites 0 fail / 0 skip，host 96 + client 31 双绿）、`pnpm openspec:check` PASS、`pnpm typecheck` PASS
- AC5: 工作树干净提交，本卡经 `pnpm backlog:move 2026-11-29-dsh-whole-client-test-harness --status 已结` 归档收口

## 落地关联

- change: none (direct: adds whole-client Vitest harness and hardens browser probes with zero product runtime contract change)

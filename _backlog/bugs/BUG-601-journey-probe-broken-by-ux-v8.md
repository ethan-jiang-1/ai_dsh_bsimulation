---
status: 修就绪
opened: 2026-12-06
severity: P1
fix: none
family: e2e-probe-ux-sync
---

# BUG-601: 端到端多旅程探针 journey.mjs 因 UX v8 文案与架构收敛大面积失败（15/19 失败）

## 症状

违反 [probes/e2e/README.md](../../probes/e2e/README.md) 对浏览器多旅程探针 [probes/e2e/journey.mjs](../../probes/e2e/journey.mjs) 的可用性约定（覆盖 boot/tabs、Cases、closed/blocked/reviewed/legacy/not-ready/malformed/symlink、Process、Settings 等 19 条真实浏览器旅程）。

在隔离 `DSH_HOME` 启动当前 `dsh --profile bizsim` 并配合 `--fixtures` 运行 `node probes/e2e/journey.mjs`：
- 预期：19 条旅程针对现行 UX v8 界面准确断言并通过（或仅报告已知活卡片 `KNOWN`）。
- 实际：**15 / 19 条旅程失败**（`exit 1`，仅 `J11`/`J16`/`J17`/`J18` 4 条接口/错误卡通过）：
  - `J1 boot-and-tabs`：`guide BizSim; seg tab 设置` 失败（右栏 Guide 已更名为 `商业决策简报`；`CockpitHub` 主分段已收敛为 `简报 | 过程`，无 `设置` Tab）；
  - `J2 cases-home`：`nine fixture cards; tag 旧版; tag 未就绪` 失败（`Cases` 4 要素降噪已移除普通卡片 `旧版`/`未就绪` 胶囊）；
  - `J3..J10`, `J13`, `J14`, `J15`, `J19`：`case card not found: <slug>`（UX v8 `3/3` 已把原始 `case-*` 目录名下沉到 `.bsim-case-question-title[title]`，卡片 `innerText` 不再暴露 raw slug；且 `FINAL` 链接文案已变为 `完整决策简报`）；
  - `J12 no-case-session`：`new session control`（文案已改为 `开始新推演`）及 `guide entry not found: BizSim` 失败。

## 根因

- **Trigger**：UX v8（`12f0f6c6`、`abf6c708`、`8e3b14ef`）重构了右栏分段 Tab、Guide 文案、`Cases` 4 要素卡片以及 `FINAL` 链接文案后，在隔离真实浏览器中运行 `probes/e2e/journey.mjs`。
- **Mechanism**：[probes/e2e/journey.mjs](../../probes/e2e/journey.mjs) 仍硬编码 UX v7 及更早版本的 UI 锚点：`focusTab('BizSim')`、`seg tab 设置`、`Cases` 卡片 `innerText.includes(slug)`、`/^(旧版|未就绪)$/` 胶囊文本、`/^FINAL$/` 链接文本以及 `clickExact('新建会话')`（未同步 `8e3b14ef` 仅更新了 `page-replay.mjs`/`dsh-page.mjs`/`cockpit-shot.mjs` 而遗漏 `journey.mjs` 与 `session.mjs`）。
- **Boundary**：更新 `journey.mjs` 仅应适配已定性的 UX v8 UI 锚点（优先使用稳定 `title` 属性与双语字典文案），不得放松 `R-037`（无回答按钮）、`G18` 读错归因、`FINAL` 符号链接拦截与 `settings-write` 写盘校验等安全断言。
- **Falsifier**：在隔离 DSH Web 服务 + `--fixtures` 环境下运行 `node probes/e2e/journey.mjs`，若 `J1..J19` 全绿且不遗漏任何安全/功能校验，即证实缺陷已消除。

## 复现

1. 在隔离 `DSH_HOME` 安装 `packages/bizsim-pack` 并运行 `node probes/e2e/journey.mjs --fixtures --workspace <ws>`。
2. 启动 `dsh --profile bizsim --port <port> --no-open` 与无头 Chrome CDP。
3. 运行 `node probes/e2e/journey.mjs --url <url> --cdp <cdp> --workspace <ws> --out <out>`，输出 `15/19 FAIL`。

## 本该红的检查

- **缺失面（执行）**：`journey.mjs` 为按需探索脚本（`probes/e2e/`），未在 UX v8 归档前运行或纳入无模型浏览器冒烟检查，导致 UX v8 大面积重命名后脚本整体失效未察觉。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-600-session-probe-requires-hidden-preset-chip
- 同组: BUG-600-session-probe-requires-hidden-preset-chip
- 不并组: BUG-595..BUG-599 属于产品源码缺陷，而非探针脚本失配。
- rejected 检查: R-046（保持 `pnpm test` 无浏览器依赖）、R-037（严守 `J4`/`J5` 无回答按钮、`J8` 读错、`J9`/`J17`/`J18` 符号链接隔离、`J13`/`J15` 写盘校验）。

## 修好判据

- 永久回归: tests/checks/e2e/probe-report.test.mjs :: journey probe selectors match UX v8 commercial labels and title-anchored case cards
- Boundary：`J4`（blocked）、`J8`（malformed）、`J9`（symlink containment）、`J13`（settings-write）、`J15`（corrupt-settings）、`J19`（current-run）等真缺陷探测断言强度不降级。

## 红绿证据

<!-- 已落修时补齐 -->

## 修复关联

- `probes/e2e/journey.mjs`
- `probes/e2e/session.mjs`
- `tests/checks/e2e/probe-report.test.mjs`

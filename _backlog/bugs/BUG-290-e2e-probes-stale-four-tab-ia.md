---
status: 调查中
opened: 2026-11-27
severity: P1
fix: none
---

# BUG-290: 实页探针 journey.mjs 与 cockpit-shot.mjs 仍依赖已退役右栏四 Tab 选择器

## 症状

运行现有实页 E2E 探针时直接失败，无法跑通最新 UI 信息架构：

- `node probes/e2e/journey.mjs --only J1` 失败退出（退出码 1）：`FAIL J1 boot-and-tabs — guide 推演过程; guide 推演设置`。
- `probes/e2e/cockpit-shot.mjs --view cases|process` 仍尝试在右侧边栏「开始」引导中查找并点击已迁出或已合入分段 Tab 的旧 Tab（`案件`、`推演过程`、`推演设置`）。

## 根因

- **Trigger → Mechanism → Symptom**: 在完成 `cockpit-native-ia-and-cases-hub`（左栏 `sidebar.panellist` 全宽 `Cases` + 右栏合一 `BizSim` 带 `Brief | Process | Settings` `SegmentedTabs`）与 `cockpit-ambient-and-live-sync`（5 个对话流感知槽位、斜杠命令、快捷键、一次性自动展开）变更后，只同步更新了 `dsh-page.mjs` 与 `page-replay.mjs`，而 `probes/e2e/journey.mjs` 与 `probes/e2e/cockpit-shot.mjs` 仍按旧四 Tab 右栏 guide 选择器定位元素，导致 `J1..J19` 全链路实页回归脚本集体失效。
- **Adjacent boundaries**: 更新探针后不得降低原有 `J1..J19` 覆盖（须继续测闭环、阻塞、复核、legacy、not-ready、malformed、symlink、run-set 拒止、no-case、quick-review、_run-settings 读写/损坏保留），并需将 `probes/e2e/README.md` 同步。
- **Falsifiable observation**: 将选择器适配为左栏 `Cases` 入口、右栏唯一 `BizSim` guide 与 `SegmentedTabs`（`简报` / `过程` / `推演设置`）后，`journey.mjs` 与 `cockpit-shot.mjs` 能跑通最新宿主界面。

## 复现

1. 在隔离 DSH GUI 上执行：
   `DSH_URL="http://127.0.0.1:3132/?token=..." DSH_CDP_PORT=9335 node probes/e2e/journey.mjs --only J1`
2. 观察输出：`FAIL J1 boot-and-tabs — guide 推演过程; guide 推演设置`，退出码 `1`。

## 本该红的检查

- `probes/e2e/*` 属于需要实机 Chrome + DSH GUI 的重型手动/CI 外部探针，未纳入 `pnpm verify:fast` 的无键单测门禁，因此信息架构重构完成后探针失效未被 `verify:fast` 捕获。

## 修复编组

- 编组: cluster
- 共同契约: `probes/e2e/` 必须与最新 UI 信息架构（左栏 `Cases` + 右栏合一 `BizSim` 分段 Tab）及 `45-cockpit-copy.md` 现行双语文案保持同步。
- 同组: BUG-290, BUG-291

## 修好判据

- `probes/e2e/journey.mjs`（`J1..J19`）与 `probes/e2e/cockpit-shot.mjs` 全部适配左栏 `Cases` + 右栏 `BizSim` `SegmentedTabs` 并补充新 UX（感知槽位、快捷键、分屏预览）断言，在隔离环境运行 `J1` 及全集通过。
- 永久回归: `probes/e2e/journey.mjs` :: `J1..J19 against current unified BizSim cockpit IA`

## 红绿证据

- 待修复阶段补齐。

## 修复关联

- `probes/e2e/journey.mjs`
- `probes/e2e/cockpit-shot.mjs`
- `probes/e2e/README.md`

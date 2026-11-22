---
topic: e2e-quality
intent: 指导第三轮缺陷发现与修复：目标 8–10 个真实新缺陷，列明发现面、缺陷门槛、编组规则与完成判据
---

# 第三轮缺陷发现与修复程序（目标 8–10 个真实缺陷）

> 状态：计划（2026-11-22）。执行：goal（80 轮预算）。
> 前两轮：14 个登记（P1 × 5、P2 × 9，另有 BUG-191 由用户发现并修复）；13 个已修，
> BUG-185 按用户选择 A 走 DSH 上游（issue `2026-11-22-dsh-blank-session-reuse`）。
> 本轮目标：**8–10 个新的、可复现、可修的缺陷**；找不到那么多就如实报数，不凑数。

## 发现面（按性价比排序）

### A. E2E 旅程（真实 dev GUI + Chrome/CDP）

- **回归**：J1–J19 全跑；`KNOWN` 行除 BUG-185 外必须转 PASS，否则是回归或漏修。
- **新旅程**（J20–J26，覆盖前两轮没走到的面）：
  - **J20 多 run workspace**：bind S1 → 新会话 S2 → projection 404 `no-run`；view/bind 的只读边界
    （185 上游修复后的 AC1/AC3；当前只记录 185，不改）。
  - **J21 adopt**：把已有 runs set adopt 到新 workspace；symlink/半套 run 的拒绝；`adopt --from`。
  - **J22 pack → publish**：FINAL/交付页/归档（`case-archive`）/导出（`case-export`）的读一致。
  - **J23 setup/init/doctor**：fresh workspace、只读目录、已有项目、坏 settings、缺失 runs。
  - **J24 HITL**：回答/egress/receipt；重复回答、越权、缺 receipt。
  - **J25 刷新/重开/并发**：settings 读写交错、cases/process/brief 刷新、失败态恢复。
  - **J26 install/手册**：新 tarball 安装、`bsim --help`、run manual 命令在目标环境成立
    （install gate 已覆盖的部分只验增量）。

### B. Keyless 回放 / 文档层（快，无模型）

`probes/dom-replay`、`probes/page-replay`、`tests/contracts/cockpit-documents`、`snapshots/`。
页面/文档的“同事实多消费者”仍是高发类，先回放再决定是否值得开 e2e。

### C. 代码审计（前两轮未扫或只扫了半径）

- 读/写边界残留：`case-archive`、`case-export`、`case-tar`、`present-receipt`、`session-log`、`trace`。
- 归因/默认值：`manual`、`publish`、`check`、`digest`、`navigation`、`ledger`、`decisions`、`posture`。
- 状态机：`case-adopt`、`init`、`setup-record`、`compat`、`migrate`、`rerun`、`clean`。
- host：`credentials`、`receipts`、`session-link`、`host/workspace`；cockpit：`new-case`、`process`。
- client：`cases`/`process`/`brief`/`settings` 的刷新与失败态；i18n、键盘可达、禁用态。
- 工具面：`checks/`、`tools/`、`scripts/` 的错误归因（只登真实产品/流程缺陷，不登风格）。

### D. 仓库自身信号

verify warning（现 6 条，5 条既有）、mutants 存活、test 慢/不稳定、`spec-trace` 未覆盖的
requirement、`openspec` 漂移、`git log` 回归点、`KNOWN` 列表。

## 缺陷门槛（每张卡必须过）

- 契约引用（spec/README/方法/既有测试）+ **确定性复现**（test 命令或 e2e 行）+ 根因（不是症状）
  + 边界（不修什么）+ falsifier（反向补丁/变体）。
- 不登记：风格、纯文案偏好、无契约依据的“应该”、需要新入口/新契约的产品决策（→ issue）、185/上游。
- 严重度 P1/P2 分流；P1 必须有“本该红的检查”。

## 修复编组与次序

- **先发现、后编组**：凑够 8 张再按契约家族编 2–3 个 change，不预设家族。
- 单卡 solo；同契约多卡 primary ← carried，各自 prove-red。
- 次序：高严重度/共享 owner 优先；每 change 先红 → 修 → prove-red → 独立评审 → 归档。
- 每 change 一条机械 guard；删掉对应的事实副本/调用者义务。

## 预算与节奏（80 轮）

- 每轮：一个发现 sweep（2–3 个面）或一张卡的完整修复周期。
- 发现到第 8 张前不开始修（避免只见树木）；第 12 轮仍 <8 就换面重启。
- 修复阶段每 2 张卡回跑 `verify:fast`；归档前 full `verify` + `test`。

## 完成判据

- 8–10 张新卡 `已修` 归档（每张 own prove-red；cluster 成员各自证据）。
- 对应 2–3 个 change 归档；`openspec:index` 已跑；verify 21 gates + test 全绿；无新增 warning。
- research thread 记录发现矩阵（面 × 结果）、实际数量、残差；少于 8 时记录已穷尽的面与原因，不凑数。
- 已知边界：BUG-185/上游 issue 不在本轮修复范围，按用户选择 A 走上游。

## 自主边界

同上一轮：不编辑 `vendor/dsh`、不写 `~/.dsh` 或 3080、不放松 spec/gate/test、不发明入口/契约、
不 push、不做 L4/release 声明；人类决策或契约缺口 → 停该卡（需要人/issue）并继续其余。

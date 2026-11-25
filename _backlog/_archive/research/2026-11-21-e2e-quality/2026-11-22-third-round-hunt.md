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

## 发现日志

- **2026-11-22 第 1 轮 sweep（读/写边界 + 谓词）**：
  - `lib/pack.mjs` 的 basis/sources/panel/PEV 读跟随 escaping symlink → **BUG-199**（P1）。
  - `lib/present-receipt.mjs` 的 receipt 文件读跟随 escaping symlink → **BUG-200**（P2）。
  - `host/workspace.mjs` 的 `sessionOwnerOf` 读 state.json 跟随 escaping symlink → **BUG-201**（P2）。
  - `host.isRunDir` 与 `projection.isRunDir` 对“只有 state.json”的目录给出相反答案 → **BUG-202**（P2）。
  - `lib/case-create.ensureRunsDir`/`writeRunSetMarker` 对悬空 symlink 跟随写 → **BUG-203**（P2）。
  - `lib/manual.manualDrift` 把 G18 折成 missing → **BUG-204**（P2）。
  - 扫过但**不是**缺陷：`case-export`/`import`（symlink 拒绝 + tar 名验证）、`case-adopt`（拒绝非案件）、
    `appendContained`/`writeAtomic`（rejectSymlinks）、`withLock`（wx）、`bsim list` 的损坏 state 归因、
    `doctor` 的 run-set 检查、slug 正则、嵌套 `manifest.json` 被排除（设计文档明说）。
- **2026-11-22 E2E J1–J18（真实 dev GUI 3132 + Chrome CDP 9333，非 model turn）**：
  J1–J11、J13–J18 全部 PASS；J12 FAIL 是 BUG-185（已知，`case-view-transient` 在飞）；
  J17 的 `KNOWN BUG-198` 仍触发（投影 200 + `brief:null`/`errors[]`，探针却要求 400）→
  **BUG-205**（证据系统：KNOWN 指向已归档卡 + 断言与契约相反）。
  其余 KNOWN 行（192/193/194/197）修复后已不触发，但指针仍是已归档卡（同卡）。
- **2026-11-22 第 2 轮 sweep（gate 归因）**：
  `bsim check --gate brief` 对 `DECISION.json = null` 同时报 “must contain a JSON object” 与
  “is missing” → **BUG-206**（P2，readiness 的 unreadable 通道没有进 gate）。
  扫过但**不是**缺陷：`bsim list`（损坏 state 有 error 行）、`adopt`（拒绝非案件）、
  `case-export`/`import`（traversal 已验证）、`writeAtomic`/`appendContained`（rejectSymlinks）、
  `withLock`（wx）。
- **本轮合计**：8 张新卡（199–206），达到目标下限；编组见下轮。

### 修复结果（change A）
`case-read-containment-residuals` 归档，BUG-199（primary）/200/201/204 已修。guard：`raw case read`
新增 `lib/pack.mjs`、`lib/present-receipt.mjs`。Reviewer 残差（非阻塞，已记）：host/ 与 manual
在静态规则扫描面之外（靠命名测试）；`isBizSimCase` 把被篡改的 state 折成 false（不 stamping，可接受）；
`readPresentReceipts` 新增抛错契约由 receipt 场景覆盖；manual 的非 GrammarError（EACCES 等）仍归 missing。

### 修复结果（change B）
`run-bundle-predicate` 归档，BUG-202 已修。`isRenderableRun`（`lib/read.mjs`）是绑定/渲染的唯一
谓词；host 与 cockpit 委托；拒绝规则仍是 spec 定义的 `state.json` 探测。Reviewer 残差：host 测试
现在永久断言 state-only 目录不会被 bind；`cockpit/cases.mjs` 静默过滤 state-only 目录（一致但未测）；
`refuseRunSet` 的内联两文件探测已改为委托 owner。

### 修复结果（change C）
`run-set-bootstrap-write` 归档，BUG-203 已修。`.gitignore`/`.bizsim.json` 用 `wx` + EEXIST→`lstat`
按名拒绝 symlink，普通文件保留；`deployment` 新增 requirement，trace 行随 change 加。Reviewer 的
“第二次 init 不重写 / 既有普通文件保留”已在归档前补成永久断言。

### 修复结果（change D1）
`brief-gate-unreadable` 归档，BUG-206 已修：brief gate 只在没有读错误时补 “is missing”，不可读
（`null`/非对象）保留自身诊断；`run-gates` 的 brief requirement 加“不可读 ≠ 缺失”子句与场景。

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

## 第三轮结果（2026-11-22）

**实际数量：8 个真实缺陷（199–206），全部修复归档；0 个凑数。**

| 卡 | 面 | change |
|---|---|---|
| 199 P1 | 代码审计：pack 附录裸读 containment | `case-read-containment-residuals` |
| 200 P2 | 代码审计：receipt 文件裸读 | 同上（cluster） |
| 201 P2 | 代码审计：host owner 裸读 | 同上（cluster） |
| 204 P2 | 代码审计：manual drift 折叠 G18 | 同上（cluster） |
| 202 P2 | 代码审计：run-bundle 谓词同名两义 | `run-bundle-predicate` |
| 203 P2 | 代码审计：引导文件悬空 symlink 跟随写 | `run-set-bootstrap-write` |
| 206 P2 | 真实 CLI：brief gate 把不可读说成 missing | `brief-gate-unreadable` |
| 205 P2 | 真实 e2e 探针：KNOWN 指向已归档卡 + J17 断言反契约 | `probe-known-guard` |

- **发现面执行情况**：J1–J18 在真实 dev GUI + Chrome 上跑过（J12 的 BUG-185 由并行
  `case-view-transient` 修复；J17 的 KNOWN 变成 BUG-205）；J20–J26 的新旅程**未执行**——在
  8 张卡（目标下限）达成前，代码审计/真实 CLI 已足够产出，未再展开；这是本轮明确未覆盖的面。
- **证据**：每卡 own `prove-red` RED→GREEN；5 个 change 各自独立 subagent REVIEW PASS 后归档；
  `verify` 21 gates、`test` 182 files 全绿；`openspec:index` 已重生成。
- **残差**：`raw case read` 静态规则只扫 `lib`+`cockpit`（host/manual 靠命名测试）；
  `isBizSimCase` 把被篡改 state 折成 false；receipt 抛错契约由场景覆盖；manual 的 EACCES 仍 missing；
  `cockpit/cases.mjs` 静默过滤 state-only 目录（一致但未测）；`case-archive` 的 `_audit.jsonl`
  append 仍可能跟随 symlink。
- **未做**：L4/release/clean-machine 声明、远端 push、vendor 编辑、`~/.dsh` 或 3080 写入。

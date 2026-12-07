---
topic: 2026-12-07-agent-progressive-disclosure-and-modularity
intent: 按泛化手册四维盘点协议对 BizSim 本仓进行的 2026-12-07 实测体检（体量、行密度、Git 热点、运行时余量与 5 个本地实证）
---

# BizSim 实测体检（2026-12-07 快照）

> 适用范围：**BizSim 本仓实例（Repo-Specific · 时点快照 2026-12-07）**——套用 [dsh-plugin-general-playbook.md](dsh-plugin-general-playbook.md) 第 5 节四维盘点协议的本仓实测结果。
> **方法与 Skill 来源**：本次诊断以泛化手册第 2 节合流的 Matt 标尺（`writing-for-agents`、`codebase-design`）与 `vendor/dsh` 原生标准（`dsh-doc-writing`、`agent-experience`、`dsh-find-simplifications`、`vendor/dsh/.oxlintrc.json` 140 字符行宽而不设全仓单文件 `max-lines`）为尺，结合本仓 `tools/evidence/surface.mjs`、只读文件体量扫描与 `git log -n 80` 热点统计完成。所有计数均为时点快照（当时工作区存在进行中的 `fix-dsh-022-cockpit-round3`），**复述前应重跑脚本核对**。

---

## 1. 维 1：全仓分面体量总览

盘点口径：排除 `vendor/`、`runtime/`、`node_modules/`、`packages/bizsim-pack/client/client.js`、二进制图片、锁文件及归档区（`openspec/changes/archive/`、`_backlog/_archive/`）。

| 分面 | 消费者 | 文件数 | 总行数 | 总大小 (KiB) | ≥300L / ≥500L | 最大文件（实测） |
|---|---|---|---|---|---|---|
| `A0` 根入口文档（`AGENTS.md` / `CHARTER.md` / `CONTEXT-MAP.md` / `README.md`） | A | 4 | 388 | 30.8 | 0 / 0 | `CHARTER.md` (134L / 11.0 KiB) |
| `A1` 规格目录 (`openspec/specs/`) | A | 17 | 1,742 | 148.6 | 0 / 0 | `openspec/specs/run/protocol/spec.md` (175L / 12.8 KiB) |
| `A2` 禁区卷 (`openspec/rejected/`) | A | 7 | 639 | 67.2 | 0 / 0 | `openspec/rejected/platform.md` (121L / 14.3 KiB) |
| `A3` 方法/策略/schema (`openspec/`) | A | 20 | 1,891 | 109.3 | 1 / 0 | `openspec/methods/bug-fix.md` (479L / 24.6 KiB) |
| `A4` 开发文档 (`docs/`) | A | 25 | 4,296 | 287.2 | 1 / 0 | `docs/engineering/dev-environment.md` (351L / 19.9 KiB)；`docs/reference/spec-trace.md` (182L / 31.5 KiB) |
| `.agents/skills/`（6 个仓级 OpenSpec 技能） | A | 6 | — | 94.0 | 1 / 0 | `.agents/skills/openspec-explore/SKILL.md` (356L / 22.9 KiB；描述合计 1,694 B) |
| `B1` 运行时角色与技能 (`packages/bizsim-pack/presets/`) | B | 16 | 721 | 42.7 | 0 / 0 | `packages/bizsim-pack/presets/lead/preset.patch.yml` (101L / 5,854 B) |
| `B2` 案件脚手架与手册 (`packages/bizsim-pack/scaffold/`) | B | 47 | 1,396 | 51.3 | 0 / 0 | `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md` (199L / 10.6 KiB) |
| `C1` 客户端源码 (`packages/bizsim-pack/src/client/`) | A | 40 | 10,016 | 499.4 | 19 / 0 | `packages/bizsim-pack/src/client/surfaces/brief.mjs` (397L / 22.9 KiB) |
| `C2` 宿主扩展 (`packages/bizsim-pack/src/host/`) | A | 6 | 1,886 | 78.1 | 3 / 0 | `packages/bizsim-pack/src/host/workspace.mjs` (484L / 19.9 KiB) |
| `C4` 包内核心库/驾驶舱/HITL (`packages/bizsim-pack/src/`) | A | 71 | 18,579 | 725.0 | 22 / 12 | `packages/bizsim-pack/src/lib/ingest-pdf.mjs` (972L / 32.9 KiB) |
| `C5` 包 CLI 与元文件 (`packages/bizsim-pack/scripts/bsim/` 等) | A/B | 31 | 4,137 | 173.1 | 3 / 0 | `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` (457L / 19.3 KiB) |
| `D1` 门禁层 (`checks/`) | A | 66 | 13,064 | 518.7 | 14 / 5 | `checks/gates/openspec.mjs` (1,912L / 83.0 KiB / 51 函数) |
| `D2` 运维工具 (`tools/`) | A | 38 | 6,504 | 257.0 | 6 / 5 | `tools/dev/gui.sh` (844L / 31.4 KiB) |
| `D3` 探针层 (`probes/`) | A | 53 | 12,150 | 515.9 | 15 / 9 | `probes/e2e/dom-replay.mjs` (1,588L / 77.5 KiB) |
| `D4` 回归测试 (`tests/`) | A | 356 | 79,559 | 3,580.1 | 74 / 34 | `tests/contracts/dsh-whole-client.vitest.ts`（工作区已涨至 4,408L / 188.7 KiB） |

**归档足迹（受 `openspec/triggers.md` 中 `T-033` 追踪）**：`openspec/changes/archive/`（2,502 文件 / 6.48 MB）+ `_backlog/_archive/`（1,012 文件 / 8.66 MB）= **3,514 文件 / 15.14 MB**，已达 `T-033` 4,000 文件告警线的 **87.9%**。仓根 `.rgignore` 已屏蔽两处归档对 `rg` 的扫描，但不屏蔽全树遍历。

---

## 2. 维 2 + 维 3：Git 近 80 提交热点 × 体量 × 行密度实证

### 2.1 热测试巨石：开发智能体第 1 上下文瓶颈（实证发现 A）

`checks/quality/complexity-budget.json` 只检查 `productFiles`，`tests/` 没有任何模块体量约束，导致修 bug 时不断向大型契约测试末尾堆砌 `it()`：

| 改动频次（近 80 提交） | 文件 | 实测体量 | 混装问题 |
|---|---|---|---|
| **15x（全仓第 1）** | `tests/contracts/dsh-whole-client.vitest.ts` | HEAD 3,728L → 当前工作区 **4,408L / 193,233 B**（38 个 `it()`） | 单文件混装 66 插件装配、slash 命令、Viewer guard、8 语言 CSS/locale 同步、fuzzing、session 回收 |
| **7x** | `tests/contracts/cockpit-client.spec.mjs` | 1,040L / 53.4 KiB | 客户端注册、字典键值与多个表层检查同处一文件 |
| **5x** | `tests/contracts/cockpit-cases-client.spec.mjs` | 2,209L / 100.8 KiB | Cases 过滤、分组、详情预览、打开异常全部堆叠 |
| **5x** | `tests/contracts/cockpit-intake-concierge.spec.mjs` | 1,478L / 62.7 KiB | 多种入案路径与状态机交互混编 |
| **4x** | `tests/contracts/cockpit-settings-client.spec.mjs` | 2,233L / 105.5 KiB | 表单草稿、跨 tab 同步、`/pace` 命令、失败回滚同文件 |
| **4x** | `tests/contracts/cockpit-expert-onboarding.spec.mjs` | 1,292L / 56.0 KiB | 多轮 onboarding 与兼容态复用在同一巨石 |

### 2.2 控制面 / 探针 / 运维盲区巨石（实证发现 B）

- `checks/gates/openspec.mjs`：**1,912L / 83.0 KiB / 51 函数**，同时承载 schema 版本、rejected 校验、手写 YAML 解析、`conforms-to` 校验、Delivery Record 对账与证明边界检查，且被 `checks/`、`tools/`、`tests/` 共 **11 处直接导入**。
- `probes/e2e/dom-replay.mjs`：**1,588L / 77.5 KiB**（3x 热点），把 Chrome/CDP 生命周期底座、纯函数几何评估器（`evaluateComposerGeometry` 等）与多端页面回放场景捆在一个文件里。
- 其余超 700L 非产品源码：`probes/e2e/journey.mjs`（1,019L）、`checks/gates/document-only.mjs`（849L）、`tools/dev/gui.sh`（844L）、`probes/eval/run.mjs`（764L）、`checks/mutants/run.mjs`（726L）、`tools/dev/lib/dev-instance.mjs`（716L）。

### 2.3 `src/client/` 的 400 行 Goodhart 效应与源码两极对照（实证发现 C）

- **400 行硬红线副作用（对照上游 `vendor/dsh/.oxlintrc.json` 仅卡 `@stylistic/max-len: 140` 而不卡全仓单文件 `max-lines`）**：`tests/contracts/client-modules.spec.mjs` 强制 `packages/bizsim-pack/src/client/` 下每个 `.mjs` `<= 400` 行，实测诱发两类畸变：
  1. **横向压行**：`packages/bizsim-pack/src/client/shell.mjs` 仅 307 行却达 **34.2 KiB**（113.9 B/行，63 行 >160 字符，最长单行 **1,160 字符**）；
  2. **贴线拥挤与浅切片**：40 个文件中 **19 个紧贴 300–397 行**（`brief.mjs` 397L、`quickstart.mjs` 396L、`registration.mjs` 395L、`helpers.mjs` 393L、`store.mjs` 393L），且恰为近 80 提交高频热点（`quickstart.mjs` 8x、`ambient.mjs` 6x、`shell.mjs` 5x、`brief.mjs` 5x、`cases.mjs` 5x）；中英字典也被机械拆成主文件（`dictionaries-en.mjs` 382L / `dictionaries-zh.mjs` 382L）与 `dictionaries-en-intake.mjs` / `dictionaries-zh-intake.mjs`。
- **源码内聚度两极对照**：`packages/bizsim-pack/src/lib/ingest-pdf.mjs`（972L）与 `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`（589L）属于高内聚低热度的纯解析深模块；而 `packages/bizsim-pack/src/cockpit/routes.mjs`（720L / 22 函数）与 `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`（813L / 29 函数）则属于多职责平铺的长模块。

---

## 3. 维 4：运行时常驻余量与二跳文档实证

### 3.1 运行时（Consumer B）贴顶与混装（实证发现 D）

由 `tools/evidence/surface.mjs` 实测并对照 `tests/contracts/presets.spec.mjs` 预算：

| 运行时载体 | 实测字节 | 预算上限 | 占比 / 余量 |
|---|---|---|---|
| `lead` `preset.patch.yml` | 5,854 B | 6,200 B | **94.4%**（余 346 B） |
| 五角色 `preset.patch.yml` 合计 | 16,208 B | 16,500 B | **98.3%**（全仓仅余 **292 B**） |
| `skill` catalog 摘要合计 | 1,693 B | 2,200 B | **77.0%**（余 507 B） |
| 11 个运行时 `SKILL.md` 正文总计 | 27,524 B | — | 其中 `lead` 7 个技能占 23,258 B |

- **过密单行 skill**：`packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md` 仅 18 行却达 `2,680 B`（~158 B/行），把子代理调度、场景计算、PEV-A 重试与 Panel 汇总塞入超长单行。
- **按需参考册未按分支切分**：`packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`（204L / 7,793 B）把中英文模板全量同文件堆叠；`packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`（199L / 10,862 B）平铺 8 类不同场景指令（另对照 `bsim --help` 仅 37L / 2,496 B）。

### 3.2 开发文档“一层极瘦、二跳偏肥”（实证发现 E）

- 根入口链已由门禁卡在预算内（`AGENTS.md` <= 100L、`CHARTER.md` <= 135L、`CONTEXT-MAP.md` <= 80L、`docs/README.md` <= 130L、`packages/bizsim-pack/scaffold/AGENTS.md` <= 60L / 500 词）；
- 但二跳高频文件偏肥：`openspec/methods/bug-fix.md`（479L / 24.6 KiB）、`docs/reference/spec-trace.md`（31.5 KiB）、`docs/engineering/testing.md`（22.9 KiB）、`docs/engineering/dev-environment.md`（351L / 19.9 KiB）、`packages/bizsim-pack/README.md`（382L / 21.9 KiB），以及 `.agents/skills/` 下 6 个 OpenSpec 技能合计 `94.0 KiB`（`.agents/skills/openspec-explore/SKILL.md` 356L / 22.9 KiB）。

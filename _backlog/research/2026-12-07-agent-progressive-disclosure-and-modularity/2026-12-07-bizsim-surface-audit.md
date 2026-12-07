---
topic: 2026-12-07-agent-progressive-disclosure-and-modularity
intent: 按泛化手册四维盘点协议对 BizSim 本仓在提交 4beb17f6 进行的 2026-12-07 实测体检（体量、行密度、热点税、既有探针与 5 个本地实证）
---

# BizSim 实测体检（2026-12-07 快照 · 基线 `4beb17f6`）

> **适用范围**：BizSim 本仓实例（Repo-Specific · 时点快照，基线提交 `4beb17f6`），按 [dsh-plugin-general-playbook.md](dsh-plugin-general-playbook.md) 第 5 节四维盘点协议实测。
> **采集手段**：复用本仓既有 `pnpm probe:surface-audit`（`probes/analyze/surface-audit.mjs`）与 `tools/evidence/surface.mjs`，叠加全仓分面扫描、`git log -n 80`（基线 `4beb17f6`）热点税统计与 `node --test tests/contracts/client-modules.spec.mjs` 实跑。所有数值为时点快照，**复述前须重跑核对**。

---

## 1. 维 1：全仓分面体量总览

盘点口径：排除 `vendor/`、`runtime/`、`node_modules/`、`packages/bizsim-pack/client/client.js`、二进制图片、锁文件及归档区（`openspec/changes/archive/`、`_backlog/_archive/`）。

| 分面 | 消费者 | 文件数 | 总行数 | 总大小 (KiB) | ≥300L / ≥500L | 最大文件（实测） |
|---|---|---|---|---|---|---|
| `A0` 根入口（`AGENTS.md` / `CHARTER.md` / `CONTEXT-MAP.md` / `README.md`） | A | 4 | 388 | 30.8 | 0 / 0 | `CHARTER.md` (134L / 11.0 KiB) |
| `A1` 规格目录 (`openspec/specs/`) | A | 17 | 1,742 | 148.6 | 0 / 0 | `openspec/specs/run/protocol/spec.md` (175L / 12.8 KiB) |
| `A2` 禁区卷 (`openspec/rejected/`) | A | 7 | 639 | 67.2 | 0 / 0 | `openspec/rejected/platform.md` (121L / 14.3 KiB) |
| `A3` 方法/策略/schema (`openspec/`，不含 `changes/`) | A | 16 | 1,717 | 103.0 | 1 / 0 | `openspec/methods/bug-fix.md` (479L / 24.6 KiB) |
| `A4` 开发文档 (`docs/`) | A | 25 | 4,296 | 287.2 | 1 / 0 | `docs/engineering/dev-environment.md` (351L / 19.9 KiB)；字节最大为完整追溯表 `docs/reference/spec-trace.md` (182L / 31.5 KiB) |
| `.agents/skills/`（6 个仓级 OpenSpec 技能） | A | 6 | 1,364 | 94.0 | 1 / 0 | `.agents/skills/openspec-explore/SKILL.md` (356L / 22.9 KiB；描述合计 1,694 B) |
| `B1` 运行时角色与技能 (`packages/bizsim-pack/presets/`) | B | 16 | 721 | 42.7 | 0 / 0 | `packages/bizsim-pack/presets/lead/preset.patch.yml` (101L / 5,855 B 磁盘) |
| `B2` 案件脚手架与手册 (`packages/bizsim-pack/scaffold/`) | B | 44 | 1,391 | 51.3 | 0 / 0 | 行数最大 `COMMUNICATION.md` (204L / 7.6 KiB)；字节最大 `OPERATIONS.md` (199L / 10.6 KiB) |
| `C1` 客户端源码 (`packages/bizsim-pack/src/client/`，39 `.mjs` + `README.md`) | A | 40 | 10,280 | 512.0 | 20 / 0 | `packages/bizsim-pack/src/client/helpers.mjs` (**446L** / 19.5 KiB) |
| `C2` 宿主扩展 (`packages/bizsim-pack/src/host/`) | A | 6 | 1,886 | 78.1 | 3 / 0 | `packages/bizsim-pack/src/host/workspace.mjs` (484L / 19.9 KiB) |
| `C4` 包内核心库/驾驶舱/HITL (`packages/bizsim-pack/src/`) | A | 71 | 18,579 | 725.0 | 22 / 12 | `packages/bizsim-pack/src/lib/ingest-pdf.mjs` (972L / 32.9 KiB) |
| `C5` 包 CLI 与元文件 (`packages/bizsim-pack/scripts/bsim/` 等) | A/B | 32 | 4,129 | 172.4 | 3 / 0 | `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` (457L / 19.3 KiB) |
| `D1` 门禁层 (`checks/`) | A | 66 | 13,064 | 518.7 | 14 / 5 | `checks/gates/openspec.mjs` (1,912L / 83.0 KiB / 51 函数) |
| `D2` 运维工具 (`tools/`) | A | 36 | 6,452 | 255.1 | 6 / 5 | `tools/dev/gui.sh` (844L / 31.4 KiB) |
| `D3` 探针层 (`probes/`) | A | 53 | 12,509 | 532.4 | 15 / 9 | `probes/e2e/dom-replay.mjs` (**1,947L / 94.0 KiB**) |
| `D4` 回归测试 (`tests/`) | A | 358 | 80,305 | 3,593.9 | 74 / 34 | `tests/contracts/dsh-whole-client.vitest.ts` (**4,491L / 192.6 KiB**) |

**归档足迹（受 `openspec/triggers.md` 中 `T-033` 追踪）**：`openspec/changes/archive/`（2,502 文件 / 6.48 MiB 内容字节）+ `_backlog/_archive/`（1,012 文件 / 8.66 MiB）= **3,514 文件 / 15.14 MiB**，已达 `T-033` 4,000 文件告警线的 **87.9%**。仓根 `.rgignore` 已屏蔽两处归档对 `rg` 的扫描，但不屏蔽全树目录遍历。

---

## 2. 维 2 + 维 3：热点上下文税、行密度与结构根因实证

### 2.1 实证发现 A — 活跃热测试与浏览器探针巨石（第 1 上下文瓶颈及汇流根因）

按 `git log -n 80`（基线 `4beb17f6`）计算 `改动频次 × 当前字节数`（排除 `pnpm-lock.yaml`、`client.js` 与 `suite-census.json`）：

| 热点税排名 | 频次 (近 80 提交) | 文件 | 体量 | 热点税 (`频次×KiB`) | 活跃态与根因说明 |
|---|---|---|---|---|---|
| **#1** | **16x** | `tests/contracts/dsh-whole-client.vitest.ts` | **4,491L / 192.6 KiB**（38 `it()`） | **3,082 KiB** | **高活跃**：`docs/engineering/testing.md` 冻结了旧 fake-`ctx` 套件，把所有新 UI 回归汇流于此，而 `checks/test/whole-client.vitest.config.ts` 第 25 行**硬编码了这唯一 1 个文件** |
| **#2** | 5x | `tests/contracts/cockpit-cases-client.spec.mjs` | 2,209L / 100.8 KiB | 504 KiB | **已冻结遗留套件**（`testing.md` 禁新增用例，仅维护既有断言；被 `docs/reference/spec-trace.md` 2 行直引） |
| **#3** | 4x | `tests/contracts/cockpit-settings-client.spec.mjs` | 2,233L / 105.5 KiB | 422 KiB | **已冻结遗留套件**（被 `docs/reference/spec-trace.md` 1 行直引） |
| **#4** | **4x** | `probes/e2e/dom-replay.mjs` | **1,947L / 94.0 KiB** | **376 KiB** | **高活跃**：同为 `testing.md` 指定的新交互/几何回归落点，单次 `a63c6d69` 即净增 367 行，混装 CDP 底座、纯几何评估器与多端回放 |
| **#5** | 7x | `tests/contracts/cockpit-client.spec.mjs` | 1,040L / 53.4 KiB | 373 KiB | 注册/字典/多表层契约混编 |
| **#6** | 5x | `tests/contracts/cockpit-intake-concierge.spec.mjs` | 1,478L / 62.7 KiB | 314 KiB | 多条入案路径状态机测试混编 |

> **关键根因结论**：`tests/contracts/dsh-whole-client.vitest.ts` 独占 **3,082 KiB** 热点税（约为第 2 名的 **6 倍**），且与 `probes/e2e/dom-replay.mjs` 一起构成当前唯二仍在持续膨胀的交互回归落点；而 `cockpit-cases-client.spec.mjs` 与 `cockpit-settings-client.spec.mjs` 已被 `docs/engineering/testing.md` 冻结，治理优先级应严格低于前两者。

### 2.2 实证发现 B — 阶段突发型的控制面与运维巨石

- `checks/gates/openspec.mjs`：**1,912L / 83.0 KiB / 51 函数**，承载 schema 版本、rejected 校验、YAML 解析、`conforms-to`、Delivery Record 对账与证明边界检查，被 `checks/`、`tools/`、`tests/` 共 **11 个文件直接导入**。在近 80 次偏 cockpit/DSH 0.2.2 的提交中为 `0x`，但在前期 `openspec/rejected` 治理波次中曾集中高频改动（属**治理波次突发型巨石**）。
- 其余超 700L 非产品脚本：`probes/e2e/journey.mjs`（1,019L）、`checks/gates/document-only.mjs`（849L）、`tools/dev/gui.sh`（844L）、`probes/eval/run.mjs`（764L）、`checks/mutants/run.mjs`（726L）、`tools/dev/lib/dev-instance.mjs`（716L）。

### 2.3 实证发现 C — `src/client/` 400 行硬线已当场击穿并诱发 CSS 压行

`tests/contracts/client-modules.spec.mjs` 强制 `packages/bizsim-pack/src/client/` 下每个 `.mjs` `<= 400` 行，在基线 `4beb17f6` 上实测呈现三项硬证据：

1. **三份活跃 `.mjs` 已击穿红线（实跑 `node --test tests/contracts/client-modules.spec.mjs` 当前直接 RED）**：`helpers.mjs`（**446L**）、`store.mjs`（**413L**）、`surfaces/doc-actions.mjs`（**402L**），另有 **17 个 `.mjs`** 紧贴 **300–400 行**（含 `registration.mjs` 399L、`brief.mjs` 397L、`quickstart.mjs` 396L），39 个 `.mjs` 中超过一半（20/39）挤在悬崖边。
2. **横向压行畸变集中在 JS 字符串承载的 CSS**：`packages/bizsim-pack/src/client/shell.mjs` 仅 309 行却达 **34.3 KiB**（~114 B/行，63 行 >160ch，最长单行 L290 达 **1,160 字符**），前 5 条超长行（1,160 / 430 / 414 / 393 / 363 字符）全部是单引号 JS 字符串包裹的 CSS 规则。**这也意味着照搬 `vendor/dsh/.oxlintrc.json` 带 `ignoreStrings: true` 的 `@stylistic/max-len` 无法捕获 `shell.mjs` 压行，必须把样式本身从压缩字符串中解放出来**。
3. **浅切片与高热度叠加**：中英字典被迫机械拆成主文件（`dictionaries-en.mjs` 383L / `dictionaries-zh.mjs` 383L）与 `-intake` 碎片；且 `src/client/` 恰是生产源码最热区（近 80 提交：`quickstart.mjs` 8x、`ambient.mjs` 7x、`shell.mjs` 6x、`cases.mjs` 6x、`store.mjs` 5x、`brief.mjs` 5x）。

**对照其他源码内聚度**：`packages/bizsim-pack/src/lib/ingest-pdf.mjs`（972L，近 80 提交 0x）与 `ingest-ooxml.mjs`（589L，0x）为高内聚纯解析深模块；`document.mjs`（654L，0x）是 `CHARTER.md` §12 单一文物文法内核；`src/cockpit/routes.mjs`（720L，1x）与 `src/lib/trajectory-diagnose.mjs`（813L，0x）属多职责平铺但当前低频模块。

---

## 3. 维 4：运行时常驻余量、既有探针与二跳文档实证

### 3.1 实证发现 D — 既有 `surface-audit` 已覆盖 Consumer B，五大热点全部贴顶 94%–98%

BizSim **已自带**只读探针 `pnpm probe:surface-audit`（`probes/analyze/surface-audit.mjs`），持续审计 `snapshots/surface/assembled.json`、根 `AGENTS.md`、`presets/`/`scaffold/`、KV-cache 前缀风险及 `dsh-base` 原生 `spill-policy`（`maxInlineTokens=12500`）与 `tool-result-pruner`（`8192 / 4096 / 1024`）。结合 `tools/evidence/surface.mjs` 实测如下：

| 载体 | 实测字节 | 既有天花板（来源） | 占比 / 余量 |
|---|---|---|---|
| 五角色 `preset.patch.yml` 合计 | 16,208 B | 16,500 B（`presets.spec.mjs`） | **98.3%**（余 **292 B**） |
| 根 `AGENTS.md`（55 行） | 7,054 B | 7,200 B（`surface-audit.mjs`） | **98.0%**（余 **146 B**） |
| `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`（204L） | 7,793 B | 8,000 B（`surface-audit.mjs`） | **97.4%**（余 **207 B**） |
| `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`（199L） | 10,862 B | 11,200 B（`surface-audit.mjs`） | **97.0%**（余 **338 B**） |
| `packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md`（77L） | 4,986 B | 5,200 B（`surface-audit.mjs`） | **95.9%**（余 **214 B**） |
| `lead` `preset.patch.yml`（101L） | 5,854 B（磁盘 5,855 B） | 6,200 B（`presets.spec.mjs`） | **94.4%**（余 **346 B**） |
| `skill` catalog 摘要合计 | 1,693 B | 2,200 B（`presets.spec.mjs`） | **77.0%**（余 507 B） |
| 11 个运行时 `SKILL.md` 正文总计 | 27,524 B | — | `lead` 7 个技能占 23,258 B |

- **高密单行技能**：`packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md` 仅 18 行却有 `2,680 B`（~158 B/行，最长单行 552 字符），单行混塞子代理调度、场景计算、PEV-A 重试与 Panel 汇总。
- **混装参考册**：`COMMUNICATION.md` 同文件堆叠中英文模板；`OPERATIONS.md` 平铺 8 类不同场景操作（而 `bsim --help` 本身仅 37L / 2,496 B）。
- **工具集评估**：`presets/lead/preset.patch.yml` 仅挂 ~14 个聚焦工具，本身并无工具泛滥问题，不宜为了微弱省 token 而在会话中途动态切工具破坏 KV-cache 前缀。

### 3.2 实证发现 E — 开发文档“入口字节逼顶、二跳操作册偏肥”（区分查找矩阵）

- **入口层**：行数仍在 `doc-contract.spec.mjs` 预算内（`AGENTS.md` 55/100L、`CHARTER.md` 134/135L、`CONTEXT-MAP.md` <=80L、`docs/README.md` <=130L、`scaffold/AGENTS.md` <=60L/500 词），但 `AGENTS.md` 字节已达 `surface-audit.mjs` 上限的 **98.0%**，`CHARTER.md` 仅余 1 行。
- **真偏肥的二跳操作/流程载体**：`openspec/methods/bug-fix.md`（479L / 24.6 KiB）、`docs/engineering/dev-environment.md`（351L / 19.9 KiB）、`docs/engineering/testing.md`（232L / 22.9 KiB）、`packages/bizsim-pack/README.md`（382L / 21.9 KiB），以及 `.agents/skills/` 下 6 个 OpenSpec 技能合计 `94.0 KiB`（`.agents/skills/openspec-explore/SKILL.md` 356L / 22.9 KiB）。
- **明确豁免的完整查找矩阵**：`docs/reference/spec-trace.md`（182L / 31.5 KiB）是受 `tests/contracts/spec-trace.spec.mjs` 逐行验证的“需求→证明”完整追溯矩阵，依 `vendor/dsh` `2026-07-04-doc-tiers-and-budgets.md` 原则**不应盲目压缩或截断**，仅在查找无关组成本显著升高时才按领域拆表。

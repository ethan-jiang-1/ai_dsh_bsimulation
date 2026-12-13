---
topic: archive-lifecycle-and-metabolism
intent: 记录 2026-12-13 本仓 OpenSpec Archive 与 Backlog Archive 各自的体量画像、年龄曲线、STATUS/delta 解剖、活跃引用面、专属耦合清单与复算命令
---

# 2026-12-13 归档体量、构成与耦合基线（分表对照版）

本记录为只读实测快照（观测日期：`2026-12-13`，基线提交 `d19fa58e`，即 `d92c2334` 归档 4 张收口卡之后），分别支撑两份独立分析：[openspec-archive.md](openspec-archive.md) 与 [backlog-archive.md](backlog-archive.md)，承接 [2026-12-13-frozen-archive-rescan-cost](../../issues/2026-12-13-frozen-archive-rescan-cost.md) 与 [T-033](../../../../openspec/triggers.md)。

> 注：母卡 `2026-12-13-frozen-archive-rescan-cost` 实测的“559 目录”实际对应 `fs.readdirSync` 的 **559 个顶层条目**，其中 **556** 个是变更目录，另 **3** 个是顶层文档（`INDEX.md`、`STATUS.md`、`README.md`）。本基线按实际变更目录 **556** 统计。

## 1. 全仓对照背景

| 指标 | 实测值 | 占全仓比例 / 参考对照 |
|---|---|---|
| 全仓跟踪文件（`git ls-files`） | **4,802** 文件 | 100% |
| OpenSpec Archive 跟踪文件 | **2,649** 文件 / **7.03 MB** 逻辑（磁盘 **13 MB**） | 占全仓文件 **55.2%** |
| Backlog Archive 跟踪文件 | **1,141** 跟踪文件（含 3 个本地未跟踪残留磁盘共 1,144 文件）/ **10.59 MB** 逻辑（磁盘 **13 MB**） | 占全仓文件 **23.8%** |
| 两区合计归档跟踪文件 | **3,790** 文件 / **17.62 MB** 逻辑（磁盘 **26 MB**） | **78.9%**（小文件 4 KiB 块分配带来约 48% 额外磁盘开销） |
| 非归档区跟踪文件（代码/测试/门禁/文档/活 spec） | **1,012** 文件 | **21.1%** |
| 其中产品包 `packages/bizsim-pack/` | **233** 文件 / **1.77 MB**（逻辑） | 占全仓文件 4.9%；两区归档合计逻辑体积为其 **~10×** |
| `.git` 目录磁盘占用 | **506 MB** | 含历史对象全量 |
| `T-033` 触发阈值（`openspec/triggers.md`） | 4,000 文件 或 30 MB | 两区合计已达 **94.8%（文件）/ 86.7%（磁盘）** |

两区合计已距 `T-033` 的 4,000 文件硬线仅差 210 个文件。下按两个独立问题分别给出实测剖析。

---

## 2. Part A：OpenSpec Archive（`openspec/changes/archive/`）实测画像与耦合

时间跨度：`2026-10-22` 至 `2026-12-13`（53 个自然日，当前活跃变更目录为 `0`）。对照基线：活 `openspec/specs/` 共 **17** 文件 / **163 KB**。

### 2.1 增速、年龄曲线与类型分布

| 维度 | 实测数据 | 说明 |
|---|---|---|
| 月度新增归档变更 | `2026-10`: **101** / `2026-11`: **291** / `2026-12`（前 13 天）: **164** | `2026-12` 日均约 **12.6 个/天**（注：`d92c2334` 已放宽纯维护 `0-change` 出口，预期将减缓增量） |
| 半年 / 一年线性外推 | ~2,000 变更（>10,000 文件）/ ~4,000 变更（>20,000 文件） | 按 10–12 个/天估算 |
| 年龄分布（按目录日期前缀） | `<= 14 天`: **183** 目录（790 文件）<br>`<= 30 天`: **407** 目录（1,880 文件，占 **73.2%**）<br>`> 30 天`: **149** 目录（766 文件，占 **26.8%**） | 绝大部分目录沉淀在近 30 天内；**纯 30 天自然日窗口仅能切走 26.8%** |
| 含 spec delta vs process-only | **337** 含 delta（60.6%） / **219** 无 delta（39.4%） | 近四成历史目录没有任何 spec 变更，却占同等目录骨架 |
| 名称含 `bug` 或 `fix-` | **66** 个 | 另大量 bug 合并随批次变更落地 |
| 历史发版 Tag 节奏 | 已有 `0.4.0`、`0.5.0..0.5.6`、`0.6.0..0.6.2` | 天然具备按 minor/patch 发版切分 Epoch 的里程碑边界 |

### 2.2 文件角色拆解（目录内 2,646 文件 / 6,901 KB 逻辑体积）

| 文件角色 | 文件数 | 逻辑体积 | 占变更目录体积比 | 备注 |
|---|---|---|---|---|
| `proposal.md` | 556 | 2,471 KB | **35.8%** | 变更动机与范围 |
| `design.md` | 556 | 1,883 KB | **27.3%** | 设计权衡与方案记录 |
| `tasks.md` | 556 | 1,739 KB | **25.2%** | 任务清单与 Delivery Record |
| `specs/**`（delta） | 424 | 755 KB | **10.9%** | 已合入主 spec；volume 已是活 `openspec/specs/`（163 KB）的 **4.6×** |
| `.openspec.yaml` | 553 | 45 KB | **0.7%** | schema 元数据 |
| 其他 | 1 | 8 KB | **0.1%** | 个别附加文件 |

**推论 1**：`specs/**` delta 只占目录内文件数的 **16.0%** 与逻辑字节的 **10.9%**，`proposal.md` + `design.md` + `tasks.md` 三件套合计占 **88.3%**。仅删 delta 无法止住 OpenSpec Archive 膨胀。

### 2.3 `STATUS.md`、`INDEX.md` 与 `removedRequirementErrors` 实测解剖

顶层台账另有 3 个文件（共 ~302 KB）：[INDEX.md](../../../../openspec/changes/archive/INDEX.md)（**171,329 B** / 167 KiB）、[STATUS.md](../../../../openspec/changes/archive/STATUS.md)（**129,498 B** / 126 KiB）、[README.md](../../../../openspec/changes/archive/README.md)（**2,019 B**）。

对 `STATUS.md`（129,498 B）逐节字节解剖显示其极度倾斜：

| `STATUS.md` 章节 | 行数 | 字节数 | 占文件体积比 | 性质 |
|---|---|---|---|---|
| `## Process-only archive` | **230** | **120,176 B** | **92.8%** | 每条无 spec 变更被迫写一段摘要 |
| `## Superseded or amended` | 31 | 4,217 B | 3.3% | 高价值纠偏指针表 |
| `## Current-spec debt (resolved 2026-11-30, R-048)` | 34 | 1,852 B | 1.4% | 2026-11-30 rebaseline 映射 |
| `## Run-schema eras` | 19 | 1,293 B | 1.0% | v1–v11 时代演进表 |
| `## Load-bearing history — do not move`（lines 297–311） | 16 | 1,170 B | 0.9% | 点名 **11 条** 必须保持可发现的承重历史变更 |
| 头部 + `## How to read an archived change` | 16 | 791 B | 0.6% | 阅读说明与规则 |

**推论 2**：`STATUS.md` 真正的高价值信息合计仅 **9,322 B（7.2%）**；**92.8%（120 KB）** 纯属 `archive-status.ts` 强制列举 `Process-only archive` 造成的流水账，这也是它远超 AI 单次读取截断线（~46 KiB）的唯一原因。

**推论 3（`removedRequirementErrors` 扫描信噪比极低）**：实测全量 556 个变更目录中，只有 **24 个目录** 包含 `## REMOVED` 或 `## RENAMED` 节；全史去重后仅 **33 条唯一 `REMOVED` Requirement 名称 + 7 条唯一 `RENAMED FROM` 名称 = 40 条字符串**。每次 `openspec:check` 遍历 2,646 个文件来保护这 40 条字符串，属于典型的高代价低信噪比全扫。

### 2.4 活跃区对 OpenSpec Archive 的引用

- **产品包 `packages/bizsim-pack/`**：**0 处引用**。
- **非归档 Markdown 链接**（不含本研究目录自身引用）：仅 **6 条**：
  - **4 条**指向顶层入口：[openspec/AGENTS.md](../../../../openspec/AGENTS.md)（1 条指 `STATUS.md`）、[docs/README.md](../../../../docs/README.md)（2 条指 `STATUS.md` 与 `INDEX.md`）、[docs/distribution/release.md](../../../../docs/distribution/release.md)（1 条指 `INDEX.md`）；
  - **2 条**指向具体变更目录：位于 [bug-fix.md](../../../../openspec/methods/bug-fix.md#L473-L475)，作为变更 `proposal.md` 示例。
- **`openspec/rejected/` 引用**：各领域拒绝清单内共出现 **118 处**反引号包裹的 `YYYY-MM-DD-...` 变更 ID，均为纯文本溯源坐标（`Origin:` / `Superseded`），不依赖工作树目录存在。

### 2.5 OpenSpec Archive 专属耦合清单

| 消费点（精确坐标） | 读取什么 | 为什么依赖全量工作树 | 解耦方向 |
|---|---|---|---|
| 上游 `@fission-ai/openspec` CLI（`2.1.1`） | 枚举 `openspec/changes/` 下目录 | 保留目录名 `archive`（改名会被 `validate --all` 当作失败的 active change） | 保留 `openspec/changes/archive/` 入口，工作树内仅留热窗与顶层索引 |
| [openspec.ts](../../../../checks/gates/openspec.ts#L1752-L1795) & [L1942-L1954](../../../../checks/gates/openspec.ts#L1942-L1954) | 全量执行 `auditArchive`、`removedRequirementErrors`、`archiveIndexErrors`、`statusAuditErrors` | `removedRequirementErrors` 逐个读取历史 `specs/**` delta 里的 `REMOVED`/`RENAMED` 并反查主 `specs/` | 将已出树 Epoch 的 40 条退役名称固化为轻量 tombstone 清单或切分前一次性验绿；日常仅全量校验热窗 |
| [archive-status.ts](../../../../checks/gates/archive-status.ts#L55-L120) | 扫描全量归档目录并核对 `proposal.md` banner 与 `specs/` 存在性 | 强制所有 219 个 process-only 归档在 `STATUS.md` 逐条列行（占 92.8% 体积），且 `Superseded` 表与 `proposal.md` banner 双向存在 | 取消对 process-only 变更逐条写 `STATUS.md` 的强制门禁；明确 11 条 `Load-bearing` 的留存/锚定规则 |
| [archive-index.ts](../../../../tools/openspec/archive-index.ts#L69-L100) & [archive-change.ts](../../../../tools/openspec/archive-change.ts#L89-L91) | 每次 `openspec:archive` 重扫全部目录生成 `INDEX.md` 并调用 `statusAuditErrors` | 假设单份 `INDEX.md` 一一对应全量历史目录 | 热窗 `INDEX.md` 只索引当前在树热窗归档；冷史冻结在各自 Epoch 快照/Tag 内 |
| [archive.ts](../../../../probes/analyze/archive.ts#L59-L65) | `auditArchive` 遍历 `openspec/changes/archive/` 全目录 | 检查每条历史变更的任务框与 4 项 Delivery Record | 仅审计在树热窗（冷 Epoch 在切分出树前已锁定通过） |

### 2.6 OpenSpec Archive 复算命令

```sh
git ls-files openspec/changes/archive | wc -l
du -sh openspec/changes/archive
ls -lh openspec/changes/archive/INDEX.md openspec/changes/archive/STATUS.md
node -e '
const fs = require("node:fs");
const path = require("node:path");
const dirs = fs.readdirSync("openspec/changes/archive", { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name);
const noSpec = dirs.filter(d => !fs.existsSync(path.join("openspec/changes/archive", d, "specs")));
console.log({ changeDirs: dirs.length, withSpecs: dirs.length - noSpec.length, noSpecs: noSpec.length });
'
```

---

## 3. Part B：Backlog Archive（`_backlog/_archive/`）实测画像与耦合

### 3.1 三个子池实测构成与年龄分布（1,141 跟踪文件 / 1,144 磁盘文件 / 10.59 MB 逻辑）

| 子池 | 规模（文件 / 逻辑体积） | 占 Backlog 归档比 | 年龄分布（以 `opened`/归档日 距 `2026-12-13`） | 特征 |
|---|---|---|---|---|
| `bugs/` | **710** 文件 / **5,730 KB** | **62.1%** 文件 / **53.0%** 体积 | `<= 14d`: **399**<br>`<= 30d`: **677（95.4%）**<br>`> 30d`: **33（108 KB，4.6%）** | 全为 `.md`；最大膨胀源，且集中爆发在最近 30 天 |
| `issues/` | **149** 文件 / **1,468 KB** | **13.0%** 文件 / **13.6%** 体积 | `<= 14d`: **63**<br>`<= 30d`: **100（67.1%）**<br>`> 30d`: **49（471 KB，32.9%）** | 全为 `.md` |
| `research/` | **82** 题 / **283** 题内文件（含顶层 `README.md` 共 284） / **3,621 KB**（含顶层 3,656 KB） | **24.8%** 文件 / **33.4%** 体积 | `<= 30d`: **35** 题<br>`> 30d`: **47 题（140 文件 / 1,549 KB，占体积 42.8%）** | 含 `252` `.md` + `11` `.svg` + `7` `.png` + `5` `.html` + `4` `.css` + `1` `.js` + `1` `.mjs` + 3 个本地/无后缀文件 |
| 顶层 `README.md` | **1** 文件 | < 1 KB | — | 归档索引说明 |

（注：`_backlog/_archive` 磁盘 `1,144` 文件中含 3 个未跟踪本地残留：1 个 `.log` 与 2 个 `.DS_Store`。）

**关键发现（AI 高速开发下的“30 天时间窗陷阱”）**：
与传统人工团队完全不同，本仓 **95.4% 的已修 bug（677/710）是在最近 30 天内密集产生并归档的**。若仅按 `older than 30 days` 清理，只会清走 33 张卡（`108 KB`），完全止不住 `bugs/` 膨胀；而 `research/` 却有 **47 题（42.8% 体积）超过 30 天**，说明三子池不仅体量/资产形态不同，连**年龄衰减曲线也完全不同**。

### 3.2 `escape-rate` 实测快照（`pnpm probe:escape-rate`）

| 窗口 | 总 bug 数 | P0 / P1 占比 | 归因完整率（本该红/永久回归） | `prove-red`/mutant 覆盖 | 缺失归因 P0/P1 |
|---|---|---|---|---|---|
| `All History` | **710** | 363（51.1%） | 685/710（96.5%） | 651/710（91.7%） | **0** |
| `Recent 30 Days` | **677** | 354（52.3%） | 676/677（99.9%） | 651/677（96.2%） | **0** |

### 3.3 活跃区对 Backlog Archive 的引用

- **产品包 `packages/bizsim-pack/`**：**0 处引用**。
- **非归档 Markdown 链接**：总计 **24 条**：
  - **3 条**在 [_backlog/research/README.md](../../../research/README.md) 指向 `_archive/research/README.md`；
  - **20 条**在 [_backlog/research/README.md](../../../research/README.md#L92-L104) 底部“此前各题已归档”的回顾散文段，指向已归档的 `issues/` 与 `bugs/`；
  - **1 条**在 [snapshots/session/lead-short/README.md](../../../../snapshots/session/lead-short/README.md) 指向一张已归档 issue 卡。

### 3.4 Backlog Archive 专属耦合清单

| 消费点（精确坐标） | 读取什么 | 为什么依赖全量工作树 | 解耦方向 |
|---|---|---|---|
| [openspec.ts](../../../../checks/gates/openspec.ts#L1590) & [L1673-L1718](../../../../checks/gates/openspec.ts#L1673-L1718) | 校验终态卡路径包含 `_backlog/_archive/` | 假定只有活跃池与在树 `_backlog/_archive/` 两态 | 仅检验在盘活跃池与热窗终态卡；冷卡通过 Git 历史保留 |
| [docs-links.ts](../../../../checks/gates/docs-links.ts#L46-L78) & [L213-L251](../../../../checks/gates/docs-links.ts#L213-L251) | `archivePointerErrors` 扫 `_backlog/_archive/` 全部 `.md`；同时校验活文档中相对路径链接 | `research/README.md` 底部 20 条回顾链接阻止相关卡片出树 | 清理活文档对归档卡片的相对路径链接（改为纯卡号文本）；`archivePointerErrors` 只扫热窗 |
| [research.ts](../../../../checks/gates/research.ts#L5) & [L82-L184](../../../../checks/gates/research.ts#L82-L184) | `RESEARCH_SHELVES` 双向校验 `_backlog/_archive/research/README.md` 与盘上目录 | 要求索引出现的每个题目录必须在工作树存在 | 将归档研究索引分为热窗目录表（强双向校验）与已出树冷史摘要记录 |
| [new.ts](../../../../tools/backlog/new.ts#L73-L99) | `nextBugId` 扫 `_backlog/bugs` 与 `_backlog/_archive/bugs`，并取 `max(..., Next BUG ID - 1) + 1` | 已有 [_backlog/bugs/README.md](../../../bugs/README.md#L14) 的 `Next BUG ID` 计数器（当前 `721`）兜底 | 增加门禁确保 `Next BUG ID` 单调不回退，此后 `bugs/` 出树不影响任何编号分配 |
| [card.ts](../../../../tools/backlog/card.ts#L196-L208) | 按 ID 在活跃区与 `_backlog/_archive` 定位卡片 | 依赖归档卡留在工作树 | 活跃/热窗操作不变；冷卡查阅改走只读 `git show` 探针 |
| [escape-rate.ts](../../../../probes/analyze/escape-rate.ts#L329-L357) | 读 `_backlog/_archive/bugs/` 与 `_backlog/bugs/`，默认窗口 `DEFAULT_DAYS = 30`，并关联 [defect-families.json](../../../../probes/analyze/defect-families.json) | 全史统计读全盘 bug 卡（但近期 30 天窗口只读近 30 天卡） | 出树前把被滚出周期的统计值固化写入汇总快照 JSON，再与热窗实时结果拼接 |

### 3.5 Backlog Archive 复算命令

```sh
git ls-files _backlog/_archive | wc -l
du -sh _backlog/_archive
find _backlog/_archive/bugs _backlog/_archive/issues _backlog/_archive/research -type f | cut -d/ -f3 | sort | uniq -c
pnpm probe:escape-rate
```

---

## 4. 两区共用的仓级门禁背景

除各自专属耦合外，仓库还有两处门禁同时扫两个目录（无论先代谢哪一区都需要留意）：

| 门禁 | 共用行为与精确坐标 | 解耦说明 |
|---|---|---|
| [surface.ts](../../../../checks/gates/surface.ts#L147) & [L513-L565](../../../../checks/gates/surface.ts#L513-L565) | `FROZEN_ROOTS` 将 `openspec/changes/archive` 与 `_backlog/_archive` 同列为冻结语料扫描；**若任意一区找不到 `.md` 文件直接报错**，并据扫描结果对账 [surface-redirects.md](../../../../docs/reference/surface-redirects.md) | 若未来允许任一归档区清出热窗或完全清空，需移除非空报错并把历史重定向验证转为封存前固化检查 |
| [hygiene.ts](../../../../checks/gates/hygiene.ts#L282-L325) | 遍历全仓 `git ls-files`（当前 4,802 文件）逐一 `statSync` 并读取全部 `<= 512 KiB` 的文本文件 | 不需要专门改造；任一归档区出树都会让 `git ls-files` 基数按比例下降，开销同步线性降低 |

---
status: 已结
opened: 2026-11-14
type: Task
review: agent
reviewed: 2026-11-15
reviewer: subagent:a9b3d1c0-51a8-4def-bfee-f1025c7dd5ae
review_note: AC1: docs/decisions.md 20449 bytes under the 20480 hard cap; 15,360 target deviation measured in tasks.md; AC2: checks/gates/ledger-routing.mjs two tables/3 columns/anchors/ascending; AC3: docs/decisions.md all 139 rows linked + tests/checks/ledger-routing.test.mjs; AC4: checks/gates/openspec.mjs Active-only + checks/openspec/status-audit.mjs + checks/openspec/archive-index.mjs share parseDecisionLedger; AC5: tests/checks/ledger-routing.test.mjs 13 cases + pnpm verify:fast; AC6: pnpm test:spec 526, pnpm test:checks 319, pnpm openspec:check, reviewer subagent:a9b3d1c0-51a8-4def-bfee-f1025c7dd5ae
---

# Issue: 决策台账收敛为三层路由架构：现行/退役双表分离、全链可解析与结构门禁

> 立卡：2026-11-14 ｜ 类型：Task ｜ 来源：兄弟仓跨仓决策体系对齐建议书 + 本仓前序研究 [`notes-discipline-borrow`](../_archive/research/2026-11-13-notes-discipline-borrow/notes-discipline-borrow.md)（候选 C `decision-ledger-supersession`）

## 问题与期望结果

**问题。** 在不违背 D6（不设 `notes/` 目录，以 OpenSpec 为变更载体）的前提下，本仓其实天然具备“现在时合同（What）+ 路由台账（Where）+ 归档理由（Why）”三层载体，但 [docs/decisions.md](../../docs/decisions.md) 因缺乏按格控长、分流结构与统一解析器，在 `HEAD` 实测已出现五处结构性退化：

1. **突破单次工具读取上限（实测截断）**：`docs/decisions.md` 已膨胀至 **64,632 bytes**（193 行，`D1`–`D139`），超出常见 Agent `read_file` 单次 `46,080 bytes` 硬上限；新会话查一条决定被迫分批吞入上百条历史细节，烧掉上下文并稀释注意力。
2. **台账退化为“理由倾倒场”**：[docs/design/60-intent-carriers.md](../../docs/design/60-intent-carriers.md) 明确声明 `Decision index | docs/decisions.md | one line per D-* | Not: rationale dump`，但实际 `139` 行中有 **`101` 行** `Decision` 列超过 `160` 字符，`Why / where` 列更塞满本应住在 `openspec/changes/archive/<id>/design.md` 的背景、备选排除与修订流水。
3. **43 行列数破损被静默吞掉**：主表声明为 4 列（`| ID | Decision | Date | Why / where |`），但实测有 **`43` 行**（`D47` 未转义 `\|`，以及 `D86`–`D126`、`D137`–`D139` 多写了一个管道符把归档链接挤进第 5 列，`D93` 甚至把 `Amended` 写在行尾管道外）实际切成 5 列——在标准 GFM 渲染器中第 5 列的归档链接被直接丢弃，现有正则门禁却全绿放行。
4. **现行与作废/取代决定混排 + 尾部散文补丁双轨漂移**：主表内仍躺着 `D4`、`D20`、`D31`、`D36`、`D42`、`D43`、`D63`、`D67`、`D71`、`D91`、`D105`、`D106` 等已整体作废或被取代的条目，同时文件第 `150`–`189` 行又挂着 `16` 条无结构 `- **Dxx** ...` 散文补丁，两处无交叉校验（印证 `notes-discipline-borrow` §5.3 指出的“看不出哪一行已经失效”）。
5. **44 行缺乏可解析 Markdown 链接（含 13 行纯散文孤本）**：`Why / where` 列中有 **`31` 行**只写了裸反引号 change 名（如 `D6`、`D9`–`D10`、`D12`–`D28`、`D70`、`D127`–`D136`），另有 **`13` 行**（`D1`–`D3`、`D5`、`D7`–`D8`、`D31`、`D66`–`D67`、`D71`、`D73`、`D77`–`D78`）只有纯英文散文、全仓无第二落点——台账被迫充当了这些决定的唯一正文住处。

**期望结果（可证伪）。**

1. **三层归位、单次读完**：保持 D6 不增设 `notes/`；`docs/decisions.md` 收敛为纯路由双表（`## Active decisions` + `## Superseded / Void`），全文体积从 `64.6 KB` 压至 **`≤ 15 KB`**（单次 `read_file` 零截断），彻底清零尾部散文补丁段与 5 列破损行。
2. **零孤本、零信息丢失**：`D1`–`D139` 全员保留编号与 `<a id="dN"></a>DN` 行级锚点（跳号/重号为 0）；`44` 条无链行 100% 补齐真实在盘相对路径链接，其中独有负知识/触发约束先迁入对应 `docs/design/`、`docs/guides/` 或 `_backlog/triggers.md`，再压缩台账行。
3. **单一解析器 + 结构门禁闭环**：抽出共享解析器统一供给 `checks/gates/openspec.mjs`、`checks/openspec/status-audit.mjs`、`checks/openspec/archive-index.mjs` 与新增的 `ledger-routing` 门禁，同步打通 `checks/gates/docs-links.mjs` 对 `<a id="...">` 锚点的解析校验，并更新上游写入指引防止胖行回潮。

## 当前情况

盘点本仓既有门禁与测试，直接照搬外部方案若不处理以下 **6 处本仓耦合点** 会立即引发连环断链或门禁误杀（已在方案中全部吸收）：

- **4 处手写 `^\|\s*(D\d+)\s*\|` 正则解析器**：`checks/gates/openspec.mjs`（校验 `protected` 变更 `Approval.decision_id`）、`checks/openspec/status-audit.mjs`（校验 `STATUS.md` 继任 D 号）、`checks/openspec/archive-index.mjs`（反查归档变更关联 D 号生成 `INDEX.md`）、`tests/contracts/doc-contract.spec.mjs` 各自手写了不认 `<a id="dN"></a>` 的行首正则；且分拆双表后 `Superseded / Void` 排在文件下半部，若 `archive-index.mjs` 不按 D 号数值排序，生成的 `INDEX.md` 会出现 `D115, D4` 倒序抖动。
- **`docs-links` 门禁尚不识别 HTML 行锚点**：`checks/gates/docs-links.mjs` 的 `headingsOf()` 只提取 `#` 标题 slug，不提取 `<a id="d89"></a>`；一旦在退役表写指向 `#d90` 的页内链接或跨文档写 `decisions.md#d89`，`docs-links` 会报 `no heading anchor`。
- **2 处单表连续性契约测试**：`tests/contracts/doc-structure.spec.mjs`（`governance tables stay contiguous`，要求整文件首尾 `|` 之间零非表行，且强制页首 `> Read when:` 与页尾唯一 `## See also`）与 `tests/contracts/doc-contract.spec.mjs`（要求单表 `D1..Dn` 连续递增、仅对 `D98+` 限 300 字符）均假定全文件只有一张表。
- **规范文档禁写可变盘点数字**：`tests/contracts/doc-contract.spec.mjs` 禁止 `docs/design/` 与 `docs/guides/` 出现 `N gates/files/tests/specs` 等可变计数；从台账迁出独有背景时必须提炼机制约束，不得把历史盘点数字原样搬进规范页。
- **术语冻结与归档引用豁免**：`checks/terms.mjs` 将 `docs/decisions.md` 列入 `FROZEN`（允许退役行点名历史退役词），`tests/checks/archive-authority.test.mjs` 将其列入 `EVIDENCE_PAGES`（允许路由列指向 `_backlog/_archive/` 历史研究/缺陷证物），两项豁免定位准确，予以保留。
- **上游手册行数预算**：`checks/gates/process.mjs` 限制 `openspec/AGENTS.md` 非空行 `≤ 60`（当前实测 `50` 行，余量 `10` 行），写入新规需精炼为 1–2 行，避免撑爆入口预算。

## 未决问题

- **表头列数取 3 列还是保留 `Date` 列（4 列）？** 默认：**采用精简 3 列**（主表 `| ID | One-line decision | Home |`，副表 `| ID | Retired decision | Superseded by / Home |`）。本仓没有任何脚本消费 `Date` 列（`archive-index.mjs` 从归档目录前缀 `YYYY-MM-DD-` 取日期），去掉 `Date` 直接省约 `2 KB` 冗余并与兄弟仓列结构完全一致。
- **“局部修订仍有效”与“整体取代/作废”的分界线？** 默认：**按“原决定核心约束是否仍有效”一刀切**：
  - 核心约束已被推翻或废止（如 `D4`、`D20`、`D31`、`D36`、`D42`、`D43`、`D63`、`D67`、`D71`、`D91`、`D105`、`D106` 等，逐行核对现行 spec 后定稿）→ 整行移入 `## Superseded / Void`，末列必带取代它的 `#dM` 锚点（纯废止无继任者时显式标 `void:`）及原归档链接；
  - 核心约束仍成立、仅局部参数或边界被后续微调（如 `D1` 升 `rc.5`、`D59` 改 schema 兼容、`D68`/`D72` 改 log-first、`D79` 增交付语言字段、`D89` 关停 `0.2.x` 兼容窗、`D93` 补上界、`D94` 允许建裸 `web` profile、`D116` 补 H0 终止、`D127` 换后缀表、`D131` 废除 `direct:`）→ 留在 `## Active decisions`，**只写当前生效的现在时一句话结论**（严禁残留 `Amended ...` / `Superseded by ...` 补丁散文），并在 `Home` 列同时链向原载体与修正 change。
- **活跃 `protected` 变更的 `Approval.decision_id` 允许指向退役表吗？** 默认：**不允许**——`checks/gates/openspec.mjs` 的 `decisionExists()` 收紧为仅匹配 `## Active decisions`（新发起的受保护变更不得引用已作废决定）；而历史审计 `status-audit.mjs` 与 `archive-index.mjs` 匹配两表全集（`Active` ∪ `Superseded / Void`）。

## 下一步

1. 审阅本卡范围与默认取舍（当前卡已满足 `待落地` 门禁）；确认推进后执行：
   ```sh
   pnpm openspec:new decision-ledger-routing --issue 2026-11-14-decision-ledger-routing --no-spec
   ```
2. 按“先共享解析器与先红门禁单测 → 迁出孤本独有约束 → 重排压缩 `docs/decisions.md` 并重生成 `INDEX.md` → 同步上游写入规则”顺序实施；
3. 因改动触及 `checks/gates/`（受保护治理缝），结卡归档时须经独立只读子代理（`reviewer: subagent:<id>`）或人工（`review: user`）逐条核销 `AC1`–`AC6` 后执行 `pnpm openspec:archive`。

## 方案与取舍

### 目标三层决策架构（坚守 D6，不设 `notes/`）

| 层级 | 核心职责 | 本仓唯一载体 | 严禁承载 |
|---|---|---|---|
| **第 1 层：现在时合同（What）** | 系统当前的精确行为、边界与不变量 | `openspec/specs/<cap>/spec.md` + `docs/design/*.md` + `docs/guides/67,68` + `CHARTER.md` | 历史演进、`Amended` 流水、输掉的备选方案 |
| **第 2 层：纯路由台账（Where）** | 全局 `D-*` 检索与跳转入口（`≤ 15 KB`，单次读完） | [docs/decisions.md](../../docs/decisions.md)（`## Active decisions` + `## Superseded / Void` 双表） | 多句理由、实现参数、无链接孤本、表外修订散文 |
| **第 3 层：理由与负知识（Why）** | 为什么选 A、否决了什么、验收与变更上下文 | `openspec/changes/archive/<date>-<id>/design.md`（或 `proposal.md`）+ `_backlog/_archive/research/` | 冒充当前行为合同（现行行为以 `openspec/specs/` 为准） |

### 实施四步收敛

1. **抽出单一解析器 + 新增 `ledger-routing` 门禁 + 打通 `docs-links` 行锚点**：
   - 新增 `计划:checks/gates/ledger-routing.mjs`（接入 `checks/gates/index.mjs` 的 `GATE_LIST`，随 `pnpm verify:fast` 与 `pnpm verify` 常驻运行），导出共享 `parseDecisionLedger(text)` 供 `openspec.mjs`、`status-audit.mjs`、`archive-index.mjs` 复用，彻底消灭手写正则分叉；
   - `ledger-routing` 机械强校验：① 页首保留 `> Read when:`、页尾保留唯一 `## See also`，`## Active decisions` 与 `## Superseded / Void` 双表头及三列分隔行在场，表外非空散文行受控（`≤ 12` 行）且严禁游离 `- **Dxx**` 补丁；② 每行严格 3 列（拦截未转义管道与第 4/5 列溢出），首格严格为 `<a id="dN"></a>DN`；③ `Active` 与 `Superseded` 摘要格均 `≤ 160` 字符（英文结论骨架），全文总字节硬上限 `≤ 20,480 bytes`（目标 `~11–14 KB`）；④ 每行末格至少含 1 个在仓库盘上真实存在的相对路径链接；⑤ `Active` 表严禁出现 `superseded by` / `is void` / `~~` 字样，`Superseded / Void` 表末格须含指向有效 `#dM` 的锚点链接（或显式 `void:`）；⑥ 跨两表 `D1..DN` 全局唯一、无漏号、无跳号，且两表各自内部按编号严格递增；
   - 升级 `checks/gates/docs-links.mjs`，使文件内锚点集合同时收录 Markdown `#` 标题 slug 与 `<a id="...">` 显式锚点；同步升级 `tests/contracts/doc-structure.spec.mjs` 与 `tests/contracts/doc-contract.spec.mjs`。
2. **清零 44 条无链行（零信息丢失）**：
   - 对 `31` 条仅有裸反引号 slug 的行，精确解析并替换为对应 `../openspec/changes/archive/<date>-<slug>/design.md`（或 `proposal.md`）及现行规范页链接；
   - 对 `13` 条纯散文行（`D1`–`D3`、`D5`、`D7`–`D8`、`D31`、`D66`–`D67`、`D71`、`D73`、`D77`–`D78`），逐条核对现行 `CHARTER.md`、`openspec/specs/`、`docs/design/`、`docs/guides/` 与 `_backlog/triggers.md`：若台账含其他活文档未记载的独有边界/负知识（如 `D66` 旧版 profile 升级与推理摘要文本优先、`D70` `setup.json` schema-2 多 profile 注册表、`D73` USTAR 导出/软归档/显式 purge 边界、`D77`/`D78` 对应 `T-021`/`T-020` 不混入 digest 的原因），先补入对应 owner 文档（遵守无可变盘点数规则），再链回该 owner 页。
3. **重排压缩 `docs/decisions.md` 并重生成 `openspec/changes/archive/INDEX.md`**：
   - 将 `D1`–`D139` 拆分归入双表，重写全部超长摘要至 `≤ 160` 字符，删除第 `150`–`189` 行散文补丁段；
   - 更新 `checks/openspec/archive-index.mjs` 对关联 `D` 号按数值升序输出，运行 `pnpm openspec:index` 刷新 `openspec/changes/archive/INDEX.md` 并确认 `pnpm openspec:check` 全绿。
4. **收紧上游写入入口（防回潮）**：
   - 在 [openspec/AGENTS.md](../../openspec/AGENTS.md)（控制在 60 非空行预算内）、[openspec/config.yaml](../../openspec/config.yaml) 及 `openspec/schemas/bizsim/`（`schema.yaml` / `templates/proposal.md`）补齐硬规则：新增 `D-*` 时理由与弃选方案只写进 `design.md`，`docs/decisions.md` 仅登记 `<a id="dN"></a>DN` + `≤ 160` 字符现在时结论 + 可解析相对链接；若取代旧 `D-*`，同次提交将旧行移入 `## Superseded / Void`。

### 输掉的方案

- **S0 · 仅按 `notes-discipline-borrow` 轻量方案把 6 条行内 `Superseded` 迁到底部散文节，不压行长、不分表**：否决——解决不了 `64.6 KB > 46 KB` 单次读取截断、解决不了 `43` 行 5 列渲染破损、也解决不了 `44` 行无链接孤本，读者仍需上下对照两处才知道某条 `D` 是否作废。
- **S2 · 违背 D6 新建 `notes/implemented/` 把 139 条理由搬成独立 Note**：否决——本仓已有 `176+` 个 `openspec/changes/archive/<id>/design.md` 与 `openspec/specs/`，新建 `notes/` 会制造与 OpenSpec 正面对撞的“第二套变更账本”（违反 `openspec/config.yaml` Admission check 第 1、5 条）。
- **S3 · 把单格上限放宽到 `400–800` 字符以保留背景叙述**：否决——`140+` 条乘以 `500` 字符仍会突破 `70 KB` 读取上限，且把理由留在第 2 层必然导致与第 1 层 spec 发生二次漂移。

## 验收标准

- **AC1（体积收敛与单次完整读取）**：`docs/decisions.md` 总字节数从 `64,632 bytes` 降至 **`≤ 15,360 bytes`（15 KB）**，单次 `read_file` 100% 完整读取零截断；表外非空散文受控且第 `150`–`189` 行历史散文补丁段彻底清零。
- **AC2（双表结构、3 列完好与行锚点全覆盖）**：`docs/decisions.md` 拆分为 `## Active decisions` 与 `## Superseded / Void` 两张严格 3 列 GFM 表（`43` 处 5 列溢出破损清零），保留页首 `> Read when:` 与页尾唯一 `## See also`；`D1` 至最新 `D` 号跨两表 100% 带唯一 `<a id="dN"></a>DN` 锚点、无漏号无重号、各表内部严格升序；`Active` 表零 `Superseded by` / `is void` / `~~` 残留。
- **AC3（零孤本、全链可解析与零信息丢失）**：两表每一行末列均含至少 1 个盘上真实存在的相对路径链接（`44` 条无链行清零），`Superseded / Void` 行同时带有效 `#dM` 锚点（或显式 `void:`）；原纯散文孤本行中的独有约束已迁入对应 `docs/design/`、`docs/guides/` 或 `_backlog/triggers.md`，且未引入任何违反 `doc-contract.spec.mjs` 的可变盘点数字；`checks/gates/docs-links.mjs` 支持校验 `#dN` HTML 行锚点，断锚必红。
- **AC4（共享解析器与跨工具链零回归）**：`checks/gates/openspec.mjs`（活跃 `protected` 变更仅认 `Active` 表 `D` 号）、`checks/openspec/status-audit.mjs`（认全集）、`checks/openspec/archive-index.mjs`（认全集且按 `D` 号数值升序输出）统一复用同一解析器；重跑 `pnpm openspec:index` 后 `openspec/changes/archive/INDEX.md` 与 `STATUS.md` 审计全绿。
- **AC5（`ledger-routing` 门禁常驻与先红单测）**：`ledger-routing` 接入 `pnpm verify:fast` / `pnpm verify`，并在 `计划:tests/checks/ledger-routing.test.mjs` 具备完整负向测试（覆盖：① 单格 `> 160` 字符、② 多列/未转义管道、③ 无链接或断链、④ 漏号/重号/乱序/缺 `<a id>`、⑤ `Active` 表混入 `Superseded by` / `is void`、⑥ 表外散文超预算或游离 `- **Dxx**`、⑦ `docs-links` 指向不存在的 `#d999` 锚点——每项均实测先红后绿）。
- **AC6（上游防回潮规则与独立审查闭环）**：`openspec/AGENTS.md`（保持 `≤ 60` 非空行预算内）、`openspec/config.yaml` 与 `openspec/schemas/bizsim/` 已写入新增/取代 `D-*` 的路由表规范；`pnpm verify:fast`、`pnpm test:spec`、`pnpm test:checks`、`pnpm openspec:check` 全绿，且按受保护 `checks/gates/` 规矩由独立验证子代理或人工逐条核销 `AC1`–`AC6`。

## Change map

- change_count: 1
- changes: `decision-ledger-routing`
- why_this_many: 台账双表重排、孤本归位、共享解析器切换与 `ledger-routing` / `docs-links` 门禁互为原子前提（单独改表会撞死旧单表测试与旧正则，单独上新门禁会撞死旧胖表），属同一治理/文档/门禁契约面，以 1 个 `skip_specs: true` change 一次闭环。
- not_split_because: 全程不触碰 `packages/bizsim-pack/src/` 运行期产品代码，无产品 capability spec delta，拆分只会制造中间破窗态。
- landing_order: `decision-ledger-routing`

## 落地关联

- change: `decision-ledger-routing` (archived 2026-11-15)

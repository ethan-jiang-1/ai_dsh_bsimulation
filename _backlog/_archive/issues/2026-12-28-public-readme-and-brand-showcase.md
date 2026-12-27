---
status: 已结
opened: 2026-12-28
type: Task
review: agent
reviewed: 2026-12-28
reviewer: agent:owner
review_note: AC1: packages/bizsim-pack/icon.svg + packages/bizsim-pack/locale/{zh,en}.json; AC2: README.md + README.en.md + pnpm test:docs; AC3: docs/assets/hero-{light,dark}.svg + docs/assets/readme-{first-screen,decision-brief,cases-hub,process-cockpit}.png; AC4: LICENSE + docs/engineering/repo-hygiene.md + checks/terms.ts; AC5: tests/contracts/readme-facts.spec.ts + tests/contracts/readme-manual-commands.spec.ts + tests/checks/release/release-status.test.ts + pnpm release:status --check; AC6: pnpm build:pack + pnpm test:docs + pnpm test:bilingual + pnpm test:checks + pnpm verify + pnpm openspec:check
---

# Issue: 对外发布级根部 README、品牌识别统一与开源门面重塑

## 问题与期望结果

当前仓根 [README.md](../../README.md) 为纯英文（129 行，紧贴 [doc-contract.spec.ts](../../tests/contracts/doc-contract.spec.ts) 的 `<= 130` 行预算），混入维护者流水与历史探针记录；两张配图仍停留在 2026-11 月初，其中 [readme-first-screen.png](../../docs/assets/readme-first-screen.png) 仍展示已在 [R-039](../../openspec/rejected/cockpit.md#r-039) 否决退役的 `新建推演` 界面，[readme-decision-brief.png](../../docs/assets/readme-decision-brief.png) 仅是一张裁切的英文窄侧栏旧卡片；插件包图标 [icon.svg](../../packages/bizsim-pack/icon.svg)（深灰四格流程图）也与客户端指南针徽标 `BizSimMark`（[brand.tsx](../../packages/bizsim-pack/src/client/contract/brand.tsx)）分裂；同时缺少仓根 MIT `LICENSE`、双语 README、高信号徽章行及现代 **Decision Studio / Cases / Executive Intake Desk** 展示。

期望基于已完成的五类外部风格样板与本仓差距审计，选定最契合 BizSim 气质的结构与品牌方案，统一指南针视觉母题，并将根部 README 及配套开源门面升级为对外发布级品质，同时严守既有 10 道机械门禁与 [R-012](../../openspec/rejected/platform.md#r-012) 发布不可变纪律。

## 当前情况

已完成 7 份研究材料（总览 + A–E 五类风格独立样板 + BizSim 现状差距与 10 道机械门禁盘点），并收束出本仓推荐定案：**「风格 A 为骨 + 风格 C 为魂 + 风格 B 补安装防坑」**。本轮仅完成调研立卡，尚未改动 [README.md](../../README.md)、`packages/bizsim-pack/`、`docs/assets/` 或 `vendor/dsh/`。

### 候选风格库与本仓审计（点击比选）

| 入口 | 定位与特点 |
|---|---|
| [研究题名页](../research/2026-12-28-dsh-plugin-readme-and-brand-showcase/README.md) | 研究题入口：问题、消费者与全部 7 份材料索引 |
| [总览与 DSH 共性规范](../research/2026-12-28-dsh-plugin-readme-and-brand-showcase/2026-12-28-00-overview-and-dsh-conventions.md) | 五类风格横向对比表 + 不挑风格的 DSH 生态 7 条共性底线 + 跨仓 5 分钟选型树 |
| [风格 A：开源桌面产品 / DSH 发行版门面型](../research/2026-12-28-dsh-plugin-readme-and-brand-showcase/2026-12-28-style-a-distribution-product-landing.md) | `oh-my-dsh` / `cherry-studio` / `lobe-chat` — 宽幅 Hero + 首屏 UI 全景 + 安全边界 + 开发命令后置 |
| [风格 B：DSH 工作台 / 能力增强插件直给型](../research/2026-12-28-dsh-plugin-readme-and-brand-showcase/2026-12-28-style-b-workbench-plugin-direct.md) | `DSH-better-sidebar` / `dsh-vision-toolkit` / `dsh-bottom-info-bar` / `dsh-market` — 版本门槛与安装前置 + 排障速查 |
| [风格 C：概念隐喻 + `Why` 叙事转化漏斗型](../research/2026-12-28-dsh-plugin-readme-and-brand-showcase/2026-12-28-style-c-concept-metaphor-funnel.md) | `dsh-engram` — 概念头图 + `Why` 对比表 + 流转图 + 带标注截图 + 诚实局限 |
| [风格 D：轻消费 / 伴生应用痛点故事型](../research/2026-12-28-dsh-plugin-readme-and-brand-showcase/2026-12-28-style-d-consumer-companion-story.md) | `dsh-pocket` / `dsh-mobile`（*Whaleness*）— 独立品牌名与 Slogan + 痛点开场 + 4 步极简上手 |
| [风格 E：极简硬核工程 / 方法论极客型](../research/2026-12-28-dsh-plugin-readme-and-brand-showcase/2026-12-28-style-e-minimalist-engineering-harness.md) | `deepseek-harness` / `oh-my-opencode` / `superpowers` / `opencode` — 纯文字/架构图/矩阵表 |
| [BizSim 现状差距与门禁盘点](../research/2026-12-28-dsh-plugin-readme-and-brand-showcase/2026-12-28-06-bizsim-gap-audit-and-gate-inventory.md) | 本仓 6 项实查现状、10 道既有机械门禁、`R-NNN` 核对与 `cafe-payback` / `cockpit-shot.ts` 截图采证入口 |

### 本仓 6 项实查事实摘要

1. 根部 [README.md](../../README.md) 纯英文且被 `doc-contract.spec.ts` 卡在 `<= 130` 行，混入 `BUG-715` 及 `2026-12-15` / `2026-12-16` rc.2 探针记录。
2. [readme-first-screen.png](../../docs/assets/readme-first-screen.png) 仍含已否决的 `新建推演` 界面（[R-039](../../openspec/rejected/cockpit.md#r-039)）；[readme-decision-brief.png](../../docs/assets/readme-decision-brief.png) 为旧窄侧栏裁切图；缺少接待台、预置示例、左栏 Cases 与全宽 Decision Studio 实拍。
3. 视觉母题分裂：客户端 [brand.tsx](../../packages/bizsim-pack/src/client/contract/brand.tsx) 为指南针 `BizSimMark`（侧栏 `商业推演 · BizSim` / `BizSim`，Hero `商业推演工作台` / `Business Simulation`），而 [icon.svg](../../packages/bizsim-pack/icon.svg) 为深灰四格流程图，[locale/zh.json](../../packages/bizsim-pack/locale/zh.json) / [locale/en.json](../../packages/bizsim-pack/locale/en.json) 为 `BizSim 推演包` / `BizSim Pack`。
4. 核心壁垒（BP → Basis → 确定性 `bsim calc` → Scenarios → 独立角色隔离评审团 → PEV-A/PEV-C → 人类 `H0/H1/H2` 检查点 → `FINAL.md`、单一写入方、零审批弹窗、零第三方运行时依赖）尚未在首屏清晰传达。
5. 缺仓根 MIT `LICENSE`、双语 README 成对文件、高信号徽章行与非官方社区 / Overlay-not-a-fork 声明。
6. `0.7.3` 已打标，唯一真实可用安装路径为本地 tarball `dsh-bizsim-pack-0.7.3.tgz`（npm / `market-index.json` 待发）；依 [R-012](../../openspec/rejected/platform.md#r-012) 不得覆写重切 `0.7.3`，包内改动须随 `0.7.4` 切版结算新 tarball。

## 未决问题

全部 4 项前置决策已拍板结清（见下）：

1. **风格组合与双语主次（人类已拍板）**：采用 **「风格 A 为骨 + 风格 C 为魂 + 风格 B 补安装防坑」**，以及 **中文主 `README.md` + 英文 `README.en.md`**（首屏 `中文 | English` 互切）。
2. **品牌名、指南针 Logo 与包内改动范围（Owner 决定）**：对外品牌统一为 **「商业推演 · BizSim」 / `BizSim`**（包名保留 `dsh-bizsim-pack`）；按客户端指南针母题 `BizSimMark` 重绘 [icon.svg](../../packages/bizsim-pack/icon.svg)；同步更新 [locale/zh.json](../../packages/bizsim-pack/locale/zh.json) 与 [locale/en.json](../../packages/bizsim-pack/locale/en.json) 的 `meta.title`（`商业推演 · BizSim` / `BizSim`）与描述；暂缓 `640×300` 插件市场预览图至 `T-024`；严守 [R-012](../../openspec/rejected/platform.md#r-012)，不覆写已打标 `0.7.3` tarball，下次 `0.7.4` 切版时结算。
3. **仓根冻结登记（`CHARTER.md` §16）与视觉资产落点（Owner 决定，人类授权）**：在 [repo-hygiene.md](../../docs/engineering/repo-hygiene.md#root-layout-registry) 登记仓根 `LICENSE` 与 `README.en.md`（`human:2026-12-28`）；明暗 Hero Banner 与新实拍截图直接**复用既有 `docs/assets/`**（已获 [hygiene.ts](../../checks/gates/hygiene.ts) `IMAGE_ALLOWED` 放行，不新增顶层目录）。
4. **README 行数预算与安装口径（Owner 决定）**：放宽 [doc-contract.spec.ts](../../tests/contracts/doc-contract.spec.ts) 中 `README.md` 至 `360` 行并同步纳入 `README.en.md: 360`（保持 `AGENTS.md` / `CHARTER.md` / `CONTEXT-MAP.md` / `docs/README.md` 预算不变）；安装命令严格按当前真实可用的 `0.7.3` 本地 tarball 口径撰写，不写未发布的 npm 安装命令。

## 下一步

已翻入 `待落地`（研究题同步 `已定性`）→ 经 `pnpm openspec:new public-readme-and-brand-showcase --issue 2026-12-28-public-readme-and-brand-showcase --domain platform --domain cockpit --domain repo --conforms-to "platform/distribution::The pack manifest declares publishable metadata and bounded host compatibility"` 开单一受控变更执行 S1–S4 → 完成后留待人类维护者走查视觉/文案与清理既有 `.git/sequencer` 状态后提交归档。

## 方案与取舍

### 1. 风格选型：风格 A 为骨 + 风格 C 为魂 + 风格 B 补安装防坑

- **不单选风格 B**：会把拥有 Cases Hub、接待台、Live Expert Room 与全宽 Decision Studio 的完整商业推演工作台压扁成普通工具列表；
- **不单选风格 D**：会削弱确定性计算、红队反驳与证据缺口账本所带来的严肃决策信任感；
- **不单选风格 E**：会彻底藏起投入最重、最直观区别于默认编程助手的 Web 界面；
- **组合方案**：用 **风格 A** 承担产品门面与首屏全景视觉，用 **风格 C** 贡献 `Why BizSim` 差异化对比表、受治理流转图与诚实 `Non-goals`，用 **风格 B** 强化版本门槛、非 `3080` 端口、重启 profile 与 `Cmd/Ctrl + Shift + R` 硬刷新防坑。

### 2. 品牌命名与单一指南针母题

- **三层解耦**：对外展示名 **「BizSim / 商业推演 · BizSim」**（Hero 副标题 `商业推演工作台` / `Business Simulation`），npm 包名保持 **`dsh-bizsim-pack`**，仓库 slug 保持 `ai_dsh_bsimulation`；
- **单一图形真源**：淘汰深灰四格连线 [icon.svg](../../packages/bizsim-pack/icon.svg)，统一派生自客户端 [brand.tsx](../../packages/bizsim-pack/src/client/contract/brand.tsx) 的**指南针（`BizSimMark`）**母题：
  1. 重绘 [icon.svg](../../packages/bizsim-pack/icon.svg)（`64×64` 纯几何 SVG，远低于市场 `32 KiB` 上限）；
  2. 新增明暗双态宽幅 Hero Banner（`docs/assets/hero-{light,dark}.svg`，`<picture>` 自适应 GitHub 亮/暗主题）；
  3. 可选：追加 `640×300` 插件详情页配图（packages/bizsim-pack/docs/preview{,.zh}.svg，文字转路径、无脚本/外链）。

### 3. 双语策略（已定案：中文主入口）

- 人类拍板采用 **中文主 `README.md` + 完整非机翻英文 `README.en.md`**，首屏顶部互切 `中文 | English`，并同步迁移 [doc-contract.spec.ts](../../tests/contracts/doc-contract.spec.ts)、[readme-facts.spec.ts](../../tests/contracts/readme-facts.spec.ts)、[readme-manual-commands.spec.ts](../../tests/contracts/readme-manual-commands.spec.ts)、[status.ts](../../tools/release/status.ts) 与 [terms.ts](../../checks/terms.ts) 覆盖双语根 README；保留 `README.md#install-in-five-minutes` 与 `README.md#status` 锚点使既有外链不断裂。

### 4. 根部 README 9 段内容架构（兼顾全部 10 道门禁）

1. **居中 Hero 首屏**：`<picture>` 指南针明暗宽幅 Banner + 产品名 + 一句话定位 + 4 枚高信号徽章（`DSH >=0.3.0-rc.4 <0.4.0-0`、`0.7.3`、CI [release-canary.yml](../../.github/workflows/release-canary.yml)、`MIT`）+ 锚点导航与 `English | 中文` + 非官方社区声明（*Unofficial community project · Overlay, not a fork*）。**硬红线**：去掉 fenced code 后的**前 25 行**严禁出现 `readme-manual-commands.spec.ts` 禁用的 9 个英文内部词（`distribution`/`bundle`/`preset`/`roster`/`patch`/`scaffold`/`host row`/`six axes`/`pack`）。
2. **Preview（30 秒看懂）**：1 张主界面全景图 + 3 张脱敏核心场景图（Executive Intake Desk / Left-sidebar Cases Hub / Full-width Decision Studio：敏感度龙卷风、四席光谱矩阵、只读 `WhatIfLab`）。全部基于预置脱敏示例 `packages/bizsim-pack/specimens/cafe-payback/` 与 [cockpit-shot.ts](../../probes/e2e/cockpit-shot.ts) / [dsh-page.ts](../../probes/e2e/dsh-page.ts) 实拍，淘汰过时 `R-039` 旧图，单图 `<= 300 KiB`。
3. **Why BizSim?（差异化对比表）**：对比「普通 AI 聊天 vs 自由多 Agent vs BizSim」，覆盖数值复算、角色隔离与异议保留、人类检查点、状态写入方与本地数据归属、运行时依赖与宿主机零审批弹窗。
4. **How a governed run works**：1 张紧凑 Mermaid 流转图（BP → Basis → 确定性 `bsim calc` → Scenarios → 独立专家评审团与红队 → PEV-A/PEV-C → 人类 `H0/H1/H2` → `FINAL.md`）+ 精简角色矩阵（**不写**静态数量词如 `5 presets` / `30 verbs` 以守 `doc-contract.spec.ts`）。
5. **What you get（4 个可感知体验块）**：受治理推演与确定性账本 / 独立角色评审团（不取平均、保留分歧）/ 交互式只读 Decision Studio / 数据归你的项目（`<project>/runs/case-<slug>/`）。
6. **Install in five minutes**：完整保留 [readme-manual-commands.spec.ts](../../tests/contracts/readme-manual-commands.spec.ts) 要求的三条有序主机命令、`dsh-bizsim-pack-0.7.3.tgz`、`dsh default: 3080`、重启与 `Cmd/Ctrl + Shift + R` 硬刷新提醒、应用内 `Plugins page` 入口、首屏安装信号（`Start page`、`**BizSim** cockpit tab`、`Process`、`left sidebar has **Cases**`、`**Decision** (\`决策\`) view`）以及 `export DSH_HOME=...`。
7. **First simulation & Where output lands**：5 步首次推演 + `case-<slug>/` 目录树 + `bsim` CLI 入口（与 `_dist/安装手册.md` 命令子集严格对齐）。
8. **Common problems, Status & Non-goals**：保留 `no workspace resolved` 排障行、保留 `^## Status$` 标题与 `<!-- release-status:start/end -->` 标记（精简历史流水）、显式列出 `Non-goals` 与零审批 / 零第三方运行时依赖 / 本地数据卸载不删除保证，链向 [\_dist/安装手册.md](../../_dist/安装手册.md)。
9. **Working on this repo (collapsed) & MIT License**：将原仓库开发引导、隔离 `DSH_HOME`、`AGENTS.md` / `docs/README.md` 导航收进 `<details>` 折叠块，致谢 DeepSeek Harness 并链接仓根 `LICENSE`。

### 5. 三份对外文档分工（单一事实源）

- **仓根 `README.md` + `README.zh.md`**：对外品牌门面、视觉展示、差异化与快速上手；
- **[packages/bizsim-pack/README.md](../../packages/bizsim-pack/README.md)**：随 tarball / npm 分发的自闭装包契约（保留 `## Known Limitations and Deferred Work` 等 [readme-limitations.ts](../../checks/gates/readme-limitations.ts) 门禁）；
- **[\_dist/安装手册.md](../../_dist/安装手册.md)**：由 `pnpm export-dist` 自动生成的带 SHA-256 与基线溯源的安装手册。

### 6. 视觉资产落点、门禁适配与 `openspec/rejected/` / `triggers.md` 核对

- **落点**：推荐复用既有 `docs/assets/`（已在 [hygiene.ts](../../checks/gates/hygiene.ts) `IMAGE_ALLOWED` 白名单内）；
- **门禁同步**：将双语 README 加入 [terms.ts](../../checks/terms.ts) 的 `LIVE_FILES`；在 [repo-hygiene.md](../../docs/engineering/repo-hygiene.md#root-layout-registry) 登记根 `LICENSE` 与双语 README；在 [release-canary.yml](../../.github/workflows/release-canary.yml) 检查 `DOCS_RE`；按拍板调整 [doc-contract.spec.ts](../../tests/contracts/doc-contract.spec.ts) 中 `README.md` 行数预算；
- **`openspec/rejected/` 核对**：已排查 `R-001`（`vendor/dsh` 绝对只读）、`R-002` / `R-003`（单发布单元与零运行时依赖）、`R-012`（`0.7.3` 标签产物不可变）、`R-039`（替换旧 `新建推演` 截图）、`R-040` / `R-042`（沿用品牌槽位与双语词典）、`R-047` / `R-049`（不建平行台账、不按文件拆变更）、`R-058` / `R-059`（无退休词、隔离开发 home 与非 `3080` 端口）；
- **`openspec/triggers.md` 核对**：经 `pnpm backlog:status` 核对当前活跃 triggers，未发现冲突或已触发项。

### 拟拆切片（拍板后进入单一 OpenSpec change tasks）

| 片 | 目标 | 主要落点 |
|---|---|---|
| S1 | 品牌、License 与门禁基座 | 按拍板重绘 `packages/bizsim-pack/icon.svg`（指南针母题）及可选 `locale/{zh,en}.json`；仓根补 MIT `LICENSE`；登记根布局表；更新 `checks/terms.ts`、`doc-contract.spec.ts` 与 `release-canary.yml` |
| S2 | 视觉资产重制 | 绘制 `docs/assets/hero-{light,dark}.svg`；依托 `cafe-payback` 示例与 `probes/e2e/cockpit-shot.ts` / `dsh-page.ts` 实拍脱敏全景及核心场景图，替换过时的 `readme-first-screen.png` / `readme-decision-brief.png`，单图 `<= 300 KiB` |
| S3 | 双语根部 README 重写 | 按 9 段骨架重写英文 `README.md` 并撰写完整中文 `README.zh.md`，保留全部契约锚点、命令子集与 `release-status` 标记，开发便签收敛进 `<details>` |
| S4 | 门禁验收与收口 | 跑 `pnpm verify:fast` + `pnpm test:docs` + `pnpm test:bilingual`（若触及 `packages/bizsim-pack/` 补 `pnpm build:pack` + `pnpm verify`），人工视觉走查后归档（注：若改动包内文件，新 tarball 依 `R-012` 随 `0.7.4` 切版结算） |

## OpenSpec 落点

- capability: openspec/specs/platform/distribution/spec.md（通过 `--conforms-to platform/distribution::The pack manifest declares publishable metadata and bounded host compatibility` 同步包图标与双语标题元数据，并重塑根部双语门面）
- 入口: 仓库根部 `README.md`（中文主）与 `README.en.md`（英文）、`packages/bizsim-pack/icon.svg`、`docs/assets/` 实拍图及 `pnpm verify` / `pnpm test:docs`
- 看到: 访客首屏看到指南针母题明暗 Hero Banner、真实脱敏 Decision Studio / 接待台 / Cases Hub / Process 座舱图、`Why BizSim` 对比表、受治理流转图与五分钟本地 tarball 安装路径，中英双语一键互切，根部含 MIT `LICENSE` 且 `icon.svg` 与 `BizSimMark` 同源
- 反例: `pnpm verify`（`root` / `hygiene` / `docs-links` / `terms` / `release` / `pack`）或 `pnpm test:docs`（`doc-contract.spec.ts` / `readme-facts.spec.ts` / `readme-manual-commands.spec.ts`）在出现任何死链、未登记根项、退休词、旧版截图/版本号、锚点缺失或命令漂移时变红
- 证据面: `pnpm build:pack` + `pnpm release:status --check` + `pnpm test:docs` + `pnpm test:bilingual` + `pnpm test:checks` + `pnpm verify` + `pnpm openspec:check` + 人类视觉与文案走查
- 明确不做: 不修改 `vendor/dsh/`（`R-001`）；不在已打标 `0.7.3` 上覆写重切 tarball（`R-012`）；不发布 npm 或虚构未上线安装命令；不破坏 `packages/bizsim-pack/README.md` 与 `_dist/安装手册.md` 契约；不改动业务运行时或 UI 交互逻辑；暂缓 `640×300` 插件市场预览图至 `T-024`

## Change map

- change_count: 1
- changes: public-readme-and-brand-showcase
- why_this_many: 所有品牌母题统一（`icon.svg` 与 `locale/{zh,en}.json`）、仓根 MIT `LICENSE` 与 `README.en.md` 登记、视觉资产重制、中文主/英文双语根 README 重写与契约测试对齐均收束进单一 `x-conforms-to` 变更。
- not_split_because: 品牌母题、视觉资产、双语根部 README 与根布局/契约门禁共同服务同一对外门面目标，遵循 R-049 不按文件或图层拆成多个变更。
- landing_order: 按单一变更顺序执行 S1 品牌与门禁基座 → S2 指南针 Hero 与脱敏实拍图 → S3 中英双语 README 重写 → S4 全门禁验证与 Delivery Record 对账（提交与归档待人类走查与既有 git sequencer 清理后执行）。

## 验收标准

- **AC1**：品牌名与图形母题单一真源——根 README 双语文件、客户端 `BizSimMark`（[brand.tsx](../../packages/bizsim-pack/src/client/contract/brand.tsx)）、及拍板纳入的 [icon.svg](../../packages/bizsim-pack/icon.svg) / `locale/{zh,en}.json` 统一为「BizSim / 商业推演 · BizSim」与指南针母题，消除深灰四格流程图分裂。
- **AC2**：双语根部 README 完整落地 9 段骨架，中英互切畅通、无死链、无虚构功能或未发布安装命令，并保留非官方社区声明、DSH 兼容范围、`Non-goals` 与 `<!-- release-status:start/end -->` 标记。
- **AC3**：旧版 `R-039` 截图已替换为基于脱敏示例与实页探针拍摄的现代界面图（单文件 `< 1 MiB`，目标 `<= 300 KiB`），明暗 Hero Banner 在 GitHub 亮/暗底色下清晰可见。
- **AC4**：仓根已补齐 MIT `LICENSE`，新增根项均按 [repo-hygiene.md](../../docs/engineering/repo-hygiene.md#root-layout-registry) 正式登记并注明人类决策日期；双语 README 已纳入 [terms.ts](../../checks/terms.ts) 的 `LIVE_FILES`。
- **AC5**：既有 README 与发包契约门禁全部对齐（`doc-contract.spec.ts`、`readme-facts.spec.ts`、`readme-manual-commands.spec.ts`、`readme-limitations.ts`、`release.ts`），未覆写已打标 `0.7.3` tarball（`R-012`）。
- **AC6**：`pnpm verify:fast`、`pnpm test:docs`、`pnpm test:bilingual` 全绿（若改动包内文件再补 `pnpm build:pack` + `pnpm verify`），并经人类维护者完成视觉与文案走查。

## 落地关联

- change: `public-readme-and-brand-showcase` (archived 2026-12-28)

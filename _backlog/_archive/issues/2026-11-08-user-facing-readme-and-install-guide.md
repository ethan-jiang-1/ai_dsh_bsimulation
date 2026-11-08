---
status: 已结
opened: 2026-11-08
type: Task
review: user
reviewed: 2026-11-08
reviewer: human:bowhead
review_note: User confirmed archive on 2026-11-08 after the landed README/manual review. Human cold-read (#1) and install-from-scratch (#9) were not separately re-run in this session; mechanical gates and the two-axis agent review were green.
---

# Issue: README 与安装手册改为使用者面向，开发面归位既有入口

> 立卡：2026-11-08 ｜ 状态：待落地 ｜ 类型：Task ｜ 结论：现在做；已拍板 2026-11-08（用户授权按推荐落地）｜ 可关闭：否
> 来源：兄弟项目（Deep Research）2026-11-07 已结卡 "user-facing README and install guide"。本卡借用其问题定义、外部依据与验收方法，不复制其项目事实。
> 关联：[D92/D95/D98](../../docs/decisions.md)、[T-024](../triggers.md)；安装面的行为 owner 是 [distribution spec](../../openspec/specs/distribution/spec.md)。

## 问题与期望结果

用户 2026-11-08 提出：兄弟项目已把 README 与安装手册改成使用者面向；本仓有同类要求，要求评估并形成本仓的 issue。

本仓现状不是"没有用户文档"，而是**三个读者共用两个页面，且用户主路径被内部机制、不可用选项和开发证据包住**：根 [README](../../README.md) 首屏从 distribution / pack / bundle / profile 讲起；生成的 [_dist/安装手册.md](../../_dist/安装手册.md) §四 把当前不可用的 registry/市场入口排在唯一可用的本地 tarball 之前，§六 先给 `--dump-config` 而不是"装好的标志"。

期望结果（可观察）：

- 一个已经在用 DSH、没读过本仓任何文档的人，只看 README，五分钟内能回答七问：**这是什么、能给我什么、装之前要什么、第一条命令是什么、第一次推演怎么走、产物落在哪、坏了去哪**。
- 完整路径看 `_dist/安装手册.md`；README 只留最短路径，不复制手册。
- 开发与 agent 内容不消失，但不占产品页：回 [AGENTS.md](../../AGENTS.md)、[60-dev-loop](../../docs/guides/60-dev-loop.md)、[00-index](../../docs/00-index.md)。
- 页面结构由测试守：README 的命令必须是手册命令的子集；手册的十二段骨架（D95）不变；`## Status` 锚点不丢。
- 不是"再写一份用户指南"：能复用既有页面就不新开文件。

## 当前情况

### 根 README（129 行，doc-contract 预算 130）

| 行 | 现在写什么 | 用户读到什么 | 处置 |
|---|---|---|---|
| 3–7 | "A DSH-native distribution… pack ships a bundle… dedicated `bizsim` profile…" | 内部工程，不是产品 | 换成结果一句话 + 2 条边界（装在 DSH 里、产物写进你的项目） |
| 9–29 | "What distribution means here" 三行模型 + 68 指南 + `runs/` + Lead session 绑定 | 还没装就先学架构 | 移回 [68](../../docs/guides/68-distribution.md)（已有）；README 留一行"它不是独立应用" |
| 31–41 | Status：0.5.0 distribution correction、delivery contract、terms ledger、data card、keyless probe、L4 未采集 | 开发证据与发布状态 | 压成 3–4 行用户可读现状；保留 `## Status`（AGENTS 锚点） |
| 43–70 | 三条 host 命令 + Plugins 页 + 重启 + `bsim setup` 19 行 + CLI 面绑定 | 命令可用，但可选机制占主路径 | 3 步安装 + "装好的标志"；`bsim setup` 降为 2 行"可选" |
| 72–89 | `bsim setup/start/init/list` + `bsim start` 内部（exec、`BSIM_WORKSPACE`、`GET /bizsim/workspace`）+ 旧路径移除/`adopt` | UI 主路径缺席；读到迁移与内部信号 | 改成 UI 首次推演 1..6；CLI 作为一行替代；迁移回手册 §九 |
| 91–100 | Layout（vendor/pack/_dist/dev/_backlog） | 贡献者内容 | 回 AGENTS.md；README 一行路由 |
| 102–118 | Develop（submodule/pnpm/source/verify/test/dev:gui/bsim/export-dist） | 贡献者内容 | 回 60-dev-loop + AGENTS；README 一行路由 |
| 120–125 | Design（00-index/CHARTER/CONTEXT-MAP/evaluation） | 贡献者与 agent 内容 | 回 00-index；README 一行路由 |
| 127–129 | Non-goals（forecast/decision/Monte Carlo/…） | 产品边界 | 保留，压成 1 行 |

首屏 129 行里约 65 行是开发、agent、证据面；用户面（安装 + quick start）约 47 行；前 10 行没有一句"你会得到什么"。两个锚点都有外部引用，不能随意删改：`## Status` 被 [AGENTS.md](../../AGENTS.md)、[65-release.md](../../docs/guides/65-release.md) 与 [doc-contract](../../tests/contracts/doc-contract.test.mjs) 引用；`README#install` 被 [AGENTS.md:25](../../AGENTS.md) 引用。

### 生成安装手册（191 行，十二段，`pnpm export-dist` 生成）

| 段 | 现在写什么 | 用户读到什么 | 处置 |
|---|---|---|---|
| 11–14 开头 | "发行版… pack 提供五个 preset、run 模板、`bsim` 数据 CLI、host 行与 cockpit client… 六轴" | 定义先于用途 | 先讲"它给 DSH 加了什么 / 你会得到什么"，再给模型 |
| §一 | pack→profile→workspace 图 + 四个 bullet + "不是" | 结构可读，但术语密度高 | 保留图；"不是"提前；术语首次出现给人话 |
| §二 | Node/DSH 范围/tarball/端口/root | 前置齐全，但 `$DSH_HOME` 未解释 | 加 DSH 版本检查命令、`DSH_HOME` 默认 `~/.dsh` 与覆盖方法 |
| §三 | 选择运行时 | 参考内容，主路径不需要先选 | 压成 2 行，指回 §二 |
| §四 | 4.1 破坏性 profile；4.2 **先 registry 包名（未发布，不可用）**，再本地 tarball；4.3 可选 setup 20 行；4.4 市场（未发布，不可用） | 三个"不可用/可选"选项包住唯一可用路径 | 4.2 本地 tarball 前置；registry/市场明确"发布后"；setup 压成 2 行；4.4 保留但降权 |
| §五 | 启动 + token 401/303/cookie/SPA 机制 | 机制先于"第一次看到什么" | 5.1 打开/选项目；5.2 第一次推演；5.3 token 机制 |
| §六 | 先 `--dump-config` 行，再真启动，再 doctor | 机器核对先于可见结果 | 先"装好的三个标志"（Plugins 页 / Lead preset / 真启动无 `did not activate`），dump 作为第 2 步 |
| §七 | patch 层优先级 | 机制先于日常设置 | 先讲 Lead 自动、locale/Trajectory 是用户设置；patch 层放最后 |
| §八–§十一 | 升级/卸载/排障/安全 | 可用 | 保留；排障按频率排序，前 3–5 行先给最常见 |
| §十二 | 已知限制 + `pnpm test:page:dsh` 开发证据 + L4 未采集 | 用户手册出现开发证据 | 压成 3–4 行"已知限制"；证据指向 evaluation/release |
| 页脚 | 生成器声明 | 保留 | 保留 |

约束：

- D95 说"checked for its twelve sections"；[manual-shape](../../tests/checks/manual-shape.test.mjs) 固定 `一、这是什么` … `十、故障排查` + `十一、安全` + `十二、已知限制与证据`。改段名或段数要同 diff 改测试，且 D95 是已记录决策 → **保留十二段，段内调序**（与兄弟项目保留 D41 十一段同一处理）。
- [manual-facts](../../tests/checks/manual-facts.test.mjs) 要求事实来自 [manual-facts.mjs](../../checks/release/manual-facts.mjs)；手册只能改 [export-dist.mjs](../../checks/release/export-dist.mjs) 模板再 `pnpm export-dist`，不能手改 `_dist`。
- [install-surface](../../tests/checks/install-surface.test.mjs) 已锁 pack README + 手册的三命令顺序；本卡新增的是 **root README ↔ 手册** 的对账，不重复它。

### 命令在干净 shell 的可跑性（新发现）

- DSH 的 home 解析是 `$DSH_HOME` > `~/.dsh`（`vendor/dsh/packages/util/home-paths/src/index.ts`）。用户 shell 通常没有 `export DSH_HOME`；README:64 的 `bsim() { node "$DSH_HOME/profiles/..." }` 和手册 §4.3/§六/§八/§九 的 `node "$DSH_HOME/profiles/..."` 在干净 shell 会展开成 `/profiles/...`，而不是 `~/.dsh/profiles/...`。
- 手册 §二 没有说明默认值或覆盖方法；`bsim setup` 会打印路径（[66](../../docs/guides/66-standalone.md) 里提到），但 README 的安装块没有使用它。
- 验收要用"干净 home 重放"而不是只读代码；如果不能自动重放，至少用 `DSH_HOME` 未设置的 shell 手工跑一遍并留记录。
- 这条与兄弟卡的验收 #3（README 的安装块在干净 home 可逐条执行）同源。

### 事实重复与漂移面

- 安装三元组至少 5 个载体：根 README 48–52、手册 51–53/62–64/69、[pack README](../../packages/bizsim-pack/README.md) 78+、[66](../../docs/guides/66-standalone.md) 32–45、[68](../../docs/guides/68-distribution.md) 66–78。D95 只统一了手册的事实源，没有让根 README 与手册对账。
- 根 README 没有对应的 install-surface 测试：[install-surface](../../tests/checks/install-surface.test.mjs) 的 `README` 是 **pack README**；[spec-trace:66](../../docs/spec-trace.md) 的 "install surface is the host's own" 也只指向 pack README/手册。
- `AGENTS.md:25` 链接 `README.md#install-dsh-plugins-page-or-dsh-plugin`；改根 README 的 Install 标题会断这个锚点（[docs-links](../../checks/gates/docs-links.mjs) 会抓），必须同 diff 更新 AGENTS 或保留标题。`65-release.md:130` 要求 `README.md#status`，`## Status` 必须保留。
- [66-standalone](../../docs/guides/66-standalone.md) 的 "## Bootstrap" 先给 `node scripts/bsim/cli.mjs setup --home ...`，再在正文说"完整的安装是 host 三命令、setup 可选"。setup 会先检查 pack 是否在 profile layer，干净机器上第一步就会失败——与手册 §四 同型（不可用或可选路径先于唯一可用路径）。
- [pack README](../../packages/bizsim-pack/README.md)（321 行）把 "Development install" 放在用户安装之前；它是 npm 包页，二期再动（兄弟项目同样把 pack README 放二期）。

### 开发面已有的家

- [AGENTS.md](../../AGENTS.md)：入口链、布局、规则、命令、隔离 dev home；这是 agent 入口。
- [60-dev-loop](../../docs/guides/60-dev-loop.md)：内环、门禁分层、何时开 change。
- [00-index](../../docs/00-index.md)：每个事实在哪；design/guides 地图。
- 本仓没有 `CONTRIBUTING.md`。兄弟项目有，所以它把开发面搬过去；本仓如果没有真实的外部贡献者通道，**不要为了搬内容新开第三个开发入口**。README 的开发者内容应压成一行路由（AGENTS / 60 / 00-index）；只有当 AGENTS 超过 140 行预算且需要人读的贡献流程时才拆 CONTRIBUTING（写触发条件，不现在建）。

## 外部依据（借用，不重复调研）

来源：兄弟项目 2026-11-07 已结卡的外部调研（未在本仓复核；样本表不复制，只取结论）。

兄弟项目交付时的可观察结果，作为可复制的先例：README 73 行（预算 60→80）、手册在 D41 十一段内做用户路径优先、新增 readme-manual-commands 契约测试首跑红→绿、冷读评分 2/5 后改到 3/5 且七问全对、install-shape-smoke 全绿。结论：这条路能交付，但冷读通常要两轮，第一轮暴露的术语/前置缺口是正常产物，不是失败。

| 来源 | 结论 | 对本仓落点 |
|---|---|---|
| [GitHub Docs · About READMEs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes) | README 回答五件事：做什么、为什么有用、怎么开始、去哪求助、谁维护；长文档另放 | 根 README 只留产品页 |
| [Standard Readme](https://github.com/RichardLitt/standard-readme/blob/main/spec.md) | Title → Short Description → Install → Usage → 附加节 → API → Maintainers → Contributing → License；Install/Usage/Contributing/License 必填 | 目标 TOC 顺序 |
| [Diátaxis](https://diataxis.fr/) | README = 短 tutorial + happy-path how-to；手册 = 分支 how-to；docs = reference/explanation | README 单路径；手册分支；docs 机制 |
| [Google 风格指南 · 步骤](https://developers.google.com/style/procedures) | 第二人称祈使句；一步一动作；位置先于动作；前置先于步骤；动作后给可观察结果 | quickstart 与"装好的标志" |
| [npm Docs · package README](https://docs.npmjs.com/about-package-readme-files) | README 写安装、配置、使用，是包页面正文 | pack README 二期 |

12 条硬规则（兄弟卡蒸馏；本仓适用）：

1. 前 10 行 = 一句话（宿主 + 结果）+ 受众，不出现内部架构词。
2. 首屏给可复制的安装块，干净机器可跑。
3. 前置写在命令之前（DSH 版本、Node、pnpm、凭据），不是命令之后。
4. quickstart 编号 1..N，一步一动作，动词开头。
5. 动作前说在哪做；动作后给可观察结果（"装好的标志"）。
6. "你会得到什么" 3–6 条结果 bullet，紧跟 quickstart。
7. 兼容矩阵短小，说明版本怎么检测；破坏性操作（重建 profile）就地警告。
8. 宿主需要重启这类操作，写在动作旁边。
9. 排障表 3–5 行：现象 → 原因 → 处置。
10. 升级、卸载、数据保留合为一节；安全一节（token/密钥/出网）。
11. 2–4 行"这不是什么"。
12. 开发者面只留一行链接（本仓 = AGENTS / 60-dev-loop / 00-index）。

不适用的部分（逐条说明，避免照搬）：

- 兄弟项目把根 README 定为中文；本仓 README 是英文、手册是中文、canonical docs 是英文 → 语言是未决问题，不在本卡擅自切换。
- 兄弟项目把开发面搬进 `CONTRIBUTING.md`；本仓没有这个文件，AGENTS/60/00-index 已是三个现成的家 → 不新开。
- 兄弟项目把 README 预算从 60 提到 80/90；本仓预算 130，目标应**更低**（约 90–100），不需要提预算。
- 兄弟项目保留 D41 十一段；本仓保留 D95 十二段，理由同型。
- 兄弟项目的 `install-shape-smoke` 本仓对应 `pack-install`/`release:smoke`；本卡不新增第二套安装 smoke，只新增命令对账测试 + 手工干净 home 重放。

## 方案与取舍

### 读者 → 页面（单一 owner）

| 读者 | 页面 | 回答的问题 |
|---|---|---|
| 使用者（第一次） | 根 README | 这是什么、值不值得装、怎么装、第一次怎么用、产物在哪、坏了去哪 |
| 使用者（边界情况） | `_dist/安装手册.md`（生成） | 前置、完整路径、升级、卸载、排障、安全、限制 |
| 贡献者 | AGENTS.md + 60-dev-loop + 00-index | 搭环境、跑验证、规则、地图 |
| Agent | AGENTS.md | 入口链、布局、纪律 |
| 想懂机制的人 | 00-index + docs/design + 68 | 设计、决策、六轴 |

### 根 README 目标结构（约 90–100 行，预算 130 不变）

```text
# BizSim on DSH
一句话结果（BP 进 → 受治理的推演/专家面板/决策简报出；人保留决策）
一句话前提（装进 DSH；产物写进你的项目）

## 你会得到什么
4 条结果 bullet：受治理的推演、独立专家面板、决策简报、产物在 runs/

## 5 分钟装好
需要：DSH 0.2.1-rc.5–<0.3、Node 22.19+ / 24+、pnpm；跑研究要模型凭据（安装不需要）
1) 建 profile（一次性；已有 bizsim 就跳过；--from-default-profile 是破坏性重建）
2) 装插件（当前唯一可用：本地 tarball；发布后：包名 / Plugins 页）
3) 启动（3132）
装好的标志：Plugins 页出现 BizSim；页面有 BizSim Lead；真启动无 did not activate

## 第一次推演
1..6（打开 → 选项目目录 → BP + 问题 + 类型 → H0/H1/H2 → 等 → 审阅 FINAL）
（CLI 替代：bsim init/list，一行）

## 产物在哪
runs/case-<slug>/ 小树：state.json / RUN_RECORD.md / BASIS / scenarios / panel / deliverables/FINAL.md
只写 runs/；卸载不删 run

## 常见问题
3–5 行：要 key 吗 / 支持哪些平台 / 会写我的项目吗 / 端口 / 卸载会删数据吗

## Status
3–4 行：0.5.0、本地 tarball 可装、npm 未发布、Web-only、L4 未采集（证据在 evaluation/release）

## 更多
完整安装与使用手册 · 开发（AGENTS / 60-dev-loop / 00-index）· 非目标
```

顺序说明：`## Status` 放底部但保留 `## Status` 标题（AGENTS 锚点 + doc-contract）；`## Install` 标题如果要改，同 diff 更新 `AGENTS.md:25` 的锚点。CLI 首次推演是否进 README：推荐 UI 主路径 + CLI 一行替代；这样 README 命令仍 ⊆ 手册（手册 §五 补 5.2 首次推演）。

### 安装手册目标（保留十二段，段内调序）

```text
标题 + 元数据表（版本/tarball/sha/日期/基线，保留）
一段用途（它给 DSH 加了什么；不是独立应用）
一、这是什么（结果 → 模型图 → 不是）
二、前置条件（dsh --version、Node/pnpm、凭据、平台、端口、DSH_HOME 默认与覆盖）
三、选择运行时（2 行；指回 §二）
四、安装（4.1 profile 破坏性警告；4.2 本地 tarball 唯一 happy path；4.2b Plugins 页；4.2c 发布后 registry；4.3 setup 可选 2 行；4.4 市场仅发布后）
五、首次启动（5.1 打开/选项目/首次看到什么；5.2 第一次推演；5.3 token 机制）
六、验证（可见标志 → dump-config 行 → doctor；说明 dump 不证明激活）
七、配置（用户设置 → patch 层）
八、升级
九、卸载与数据
十、故障排查（最常见的 3–5 行先，其余表）
十一、安全
十二、已知限制与证据（压成 3–4 行；证据指 evaluation/release）
页脚：生成器声明
```

原则：主路径只留一条，其余降权；"验证"先界面可见，再机器核对；术语首次出现给人话；`$DSH_HOME` 默认值写进 §二，命令用 `export DSH_HOME="${DSH_HOME:-$HOME/.dsh}"` 或 `bsim setup` 打印的绝对路径。

### owner 与防漂移

- 完整安装合同 = `_dist/安装手册.md`（生成源 [export-dist.mjs](../../checks/release/export-dist.mjs)）；最短路径 = 根 README；六轴与生命周期 owner = [68](../../docs/guides/68-distribution.md) + [distribution spec](../../openspec/specs/distribution/spec.md)。README/手册不再各写一份"完整安装"。
- 新增契约测试：`tests/checks/` 下新建 readme-manual-commands 测试文件。根 README 代码块里的 `dsh`/`node .../scripts/bsim/cli.mjs` 命令（去注释后逐字；`$DSH_HOME` 导出与 DSH 范围另有断言）必须逐字出现在 `_dist/安装手册.md`；测试同时断言 README 至少有 N 条命令，防空断言。先红后绿（当前 README 的 `bsim()` 函数和 `bsim init` 都不在手册里，首跑应红）。
- 若要更强，把根 README 纳入 [distribution spec](../../openspec/specs/distribution/spec.md) 的 "install surface" requirement（新增场景），但这是 requirement 变更，需 spec delta；本卡先走 docs/tooling + 测试，若 review 认为 README 是发行面合同，再升级为 contract change。
- [spec-trace](../../docs/spec-trace.md) 的 distribution 行补一条 "README commands are a subset of the manual"，或复用现有行；不新增 capability。

### 实施顺序（若获授权）

1. 先加测试（红）：README 命令 ⊆ 手册；README 结构断言（前 10 行无内部词、`## Status` 在、安装块顺序）。
2. 改 [export-dist.mjs](../../checks/release/export-dist.mjs) 模板（手册段内调序 + 补首次推演 + `$DSH_HOME`），`pnpm export-dist` 重生成 `_dist/安装手册.md`。
3. 重写根 README（目标结构；开发者面一行路由）。
4. 同 diff 更新 `AGENTS.md:25` 锚点（若改标题）、[65-release](../../docs/guides/65-release.md)/[66](../../docs/guides/66-standalone.md)/[68](../../docs/guides/68-distribution.md)/[00-index](../../docs/00-index.md) 的 owner 口径（只改必要句）。
5. 冷读探针 + 干净 home 重放；记录在 change design.md（不新建 notes 层）。
6. `pnpm verify` + `pnpm test` + `pnpm openspec:check`；手册 `manual-shape`/`manual-facts` 与 release gate 的四行事实绿。

### 输掉的方案

- **README 只做导航**（现状加强版）：用户仍要跳一次，首屏仍是内部工程。
- **新建 docs/user-guide.md**：手册已经是用户指南；多一跳，且违反"能复用就不新开"。
- **新建 CONTRIBUTING.md**：AGENTS/60/00-index 已是三个家；再开 = 第三个开发入口。
- **只改文案不改结构**：前 10 行仍是架构；手册 §四 的不可用选项仍在唯一路径之前。
- **同轮双语或中文 README**：没有英文/中文读者证据；维护翻倍；语言另决。
- **把手册改成新段数**：破 D95 十二段 + manual-shape；同兄弟项目保留骨架的处理。
- **删除开发内容**：信息丢失；诊断表每一行都要有落点。

## 已拍板（2026-11-08，用户授权按推荐落地）

1. **语言**：根 README 保持英文，手册保持中文；本轮不切中文、不做双语。理由：canonical docs 与 pack README 是英文，产品手册是中文；语言切换是独立内容决策，没有读者证据前不擅自改。
2. **CONTRIBUTING**：不新建。README 一行路由到 AGENTS / 60-dev-loop / 00-index。触发新建：AGENTS 超过 140 非空行预算且需要人读的贡献流程，或出现外部贡献者。
3. **截图**：条件项。实现时先看有没有真实、无 token 的页面渲染；有则 `docs/assets/` 放 1–2 张（首屏 + 决策简报），没有则明确记录"本轮不拍"，不伪造。截图不作为关闭阻塞项。
4. **手册骨架**：保留十二段标题（D95 + manual-shape），只做段内调序与内容改写；不新增或改段名。
5. **Status**：保留 `## Status`，压成 3–4 行用户可读现状；详细证据指 evaluation/release，不新建第二份状态。
6. **首次推演主路径**：UI 主路径（打开 → 选项目 → BP/问题/类型 → H0/H1/H2 → FINAL），CLI `bsim init/list` 一行替代；手册 §五补首次推演。
7. **66 Bootstrap**：同 change 修顺序：host 三命令在前，`bsim setup` 可选在后；只改这一段，不顺带重写 66。
8. **pack README**：二期，和 npm 发布/T-024 一起改；本轮只记录，不动 321 行。
9. **Change map**：1 个 skip_specs docs/tooling change `readme-manual-user-path`，class `contract`，review 用独立 agent（不 skipped，因为用户要求 review），archive 用 `--skip-specs`。根 README 纳入 docs contract 的方式是测试，不是 distribution spec delta；若 review 认为必须成为发行面 requirement，再升级。

## Change map

- change_count: 1
- changes: `readme-manual-user-path`
- why_this_many: README、生成手册、命令契约测试、`$DSH_HOME` 口径、66 的安装顺序必须在同一 diff 对账；拆开会产生过渡期漂移，也没有独立 capability 边界。
- not_split_because: 这是同一份用户安装/使用面的文档与测试，不是两个可独立验收的行为；pack README 与 spec delta 已明确排除。
- landing_order: single

## 下一步

- 卡已 `待落地`；change `readme-manual-user-path` 已开并实现（8/8 tasks；独立 standards/spec review 无硬问题）。
- `pnpm verify`、`pnpm test`、`pnpm test:coverage`、`pnpm openspec:check` 已过；冷读代理与干净 shell 记录在 change design。
- 2026-11-08 用户确认归档；#1（真人冷读）与 #9（从零装）未在本次会话单独重跑，review_note 记录这一边界。
- 归档后卡与 change 同步移入 archive；不 push。

## 验收标准

1. **冷读者探针**：只给根 README（不给 AGENTS/docs），一个已在用 DSH、没读过本仓文档的读者回答七问全对；不把未发布 registry/市场当成当前可用路径；问答记录进 change design.md（不新建 notes 层）。
2. **首屏术语**：README 前 25 行正文（代码块除外）不出现 `distribution`、`bundle`、`preset`、`roster`、`patch`、`scaffold`、`host row`、`six axes`、`pack`；`profile` 只允许作为命令参数出现，且同句给人话（"DSH 的命名配置"）。
3. **命令可跑**：README 安装块在干净 shell 可逐条执行；`$DSH_HOME` 未导出时走 `~/.dsh` 默认或 `bsim setup` 打印的绝对路径；"已有 profile 就跳过第 1 步"的破坏性警告紧邻命令；`--from-default-profile` 的破坏性说明同屏可见。
4. **手册主路径**：§四 本地 tarball 是第一条可用路径，registry/市场明确"发布后"；§五 含第一次推演；§六 先可见标志后 dump；§七 先用户设置后 patch 层；十二段标题不变；manual-shape、manual-facts、release gate 的四行事实绿。
5. **开发面归位**：README 的开发者内容只剩 1 行路由；AGENTS/60-dev-loop/00-index 可读且未被打散；没有新建 CONTRIBUTING（除非未决问题 2 拍板新建并记录理由）。
6. **机械门**：`pnpm verify`、`pnpm test`、`pnpm openspec:check` 全绿；新增 readme-manual-commands 先红后绿且非空断言；README ≤ 130 行（不提预算）；docs-links/anchors 绿；`AGENTS.md:25` 的 README 锚点仍解析（改标题则同 diff 更新）。
7. **信息不丢**：当前情况与诊断表的每一行现有内容都能在新结构里指到落点；`_dist/安装手册.md` 仍被 README 链接；`## Status` 仍在且 AGENTS 链接仍解析。
8. **证据**：`pnpm export-dist` 从源重生成手册（不手改 `_dist`）；干净 home 重放或冷读记录留档；若做截图，来自真实页面、无 token、alt 文本在场。
9. **用户验收**：用户按新 README 从零装一次，或明确认可"可照做"；这是本卡的关闭条件之一。

## 已知风险

- **命令多处复制**（README/手册/pack README/66/68）会漂移 → README 只留最短路径 + 新测试对账；pack README 二期。
- **信息丢失**：删掉的每一句都要有落点（当前情况表就是清单），否则开发者找不到机制说明。
- **生成物**：手册只能改源再重导出；`_dist` 只有四行事实 gate 会查，手改正文不会被发现，所以"改源再 `pnpm export-dist`"是纪律，不是自动检测。
- **D95 十二段**：改段名或段数会碰 manual-shape；保留骨架、段内调序。
- **`$DSH_HOME`**：如果 canonical 命令仍用未导出的 `$DSH_HOME`，验收 #3 会红；这是本轮必须解决的真实缺陷，不是文案。
- **锚点**：改 `## Install` 标题会断 `AGENTS.md:25`；改 `## Status` 会断 `65:130` + doc-contract。
- **冷读成本**：一个读者 + 一次记录；没有读者就明确不声称通过，不用 agent 代替。
- **截图腐烂**：只放 1–2 张；UI 大改时重拍，写进 60-dev-loop 或 change design。
- **语言**：若选中文 README，pack README/英文 docs 的一致性成本要另算；不在本轮偷偷混搭。
- **范围蔓延**：66 的 Bootstrap 顺序、pack README、spec delta 都可能把 1 change 撑大；未决问题 7/8/9 先把边界拍死。

## 关闭条件

- 验收 1–9 全绿；用户验收（第 9 条）完成；按 [issues-to-openspec](../methods/issues-to-openspec.md) 选 change 并同 closeout 归档；若最终 0 change，`why_this_many` 以 `direct:` 开头并记录理由。

## 落地关联

- change: `readme-manual-user-path` (archived 2026-11-08)

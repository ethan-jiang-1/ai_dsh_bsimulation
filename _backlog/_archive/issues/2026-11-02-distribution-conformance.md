---
status: 已结
opened: 2026-11-02
type: Feature
review: agent
reviewed: 2026-11-02
reviewer: agent
review_note: migration review of the three archived distribution changes and the card's recorded verify/test evidence; no fresh page or model run
---

# Issue: 按 FAQ 26 把「插件发行」收敛成一份完整可控的 DSH 发行版

> 立卡: 2026-11-02 | 状态: 已结 | 类型: Feature

判据：[26_harness-release](../../../deepseek-harness/_faq_on_digested/26_harness-release)（`00-index`、`10-foundations/10-taxonomy`、`50-lifecycle`、`90-advisor/91-checklist`）。
本轮审计证据：6 路并行审计（术语、六轴、生命周期、历史残留、文档清单、数据/配置），逐条 `path:line` 见下方「当前情况」。
基线：`pnpm verify` 14 gates PASS，`pnpm test` 833 pass（2026-11-02 18:20）。

## 问题与期望结果

仓库的**包形态**已经对齐（bundle、6 份 patch、preset、client、icon+locale），但**交付单位的说法**和**生命周期负责人**没有对齐：

1. 26 的三个中心词 `发行版` / `发行方` / `六轴` 在 live 载体出现 **0 次**；被 26 退役的 `plugin product` / `产品 profile` 出现在 **9 个 live 载体、13 处**（含两个 authoritative spec）。
2. 六轴没有 owner：runtime 只查 truthy、patch 层从不读 `skippedBundles`、app surface 不在 gate、lifecycle 只有入口两句；`engines.dsh` 的 ceiling 能过 gate。
3. 生命周期被产品自己做了一遍：`bin.bsim` 被 gate 强制、`bsim setup` 写 4 行 profile 并能在干净 profile 上先写后失败、`bsim uninstall` 是唯一清理工具却随包删除、run 内再生成 launcher。
4. 数据卡仍是分类标签：`six data layers` 与 `6+2 planes` 两套并存；owner 只在 1/6 张表出现；删除指令 31/47。
5. 文档形状与事实源：README 七问缺 Q2/排障；手册十段缺选运行时/验证/配置/安全；安装三元组 5 个载体；`market-index.json` 死引用；手册 §2.1 会启动 GUI。
6. 漂移：engine ceiling 2 处、`workspace/` rename pending 8 处、13 vs 14 gates、deployment spec 要求 setup 装包而代码拒绝、卸载行数 3 vs 4。
7. 历史噪声：archive 53k 行 vs live 7.7k；6 处 live 文档把 archive 当权威；`CHARTER` 的「第二入口」反模式没有 owner 也没有 gate。
8. 没有术语 gate；26 自己用 `verify.mjs:364-430` 的 retired list 防复发，仓库没有等价物。

**期望结果（可观察）**

- 一个新 agent 只读一页就能回答：这份发行版六轴谁负责、装/更/卸各走哪条命令、卸载后什么留下。
- live 载体里不再出现退役词；`terms` gate 在旧词上变红。
- 安装只走 Plugins 页 / `dsh plugin`；`bsim` 不是 package bin、不是安装通道、不写 profile；卸载只删部署记录，数据与 profile 都不动。
- 每份持久事实在数据卡有一行 10 个字段；没有第二套分类表。
- 所有旧说法被替换，历史只保留 load-bearing 部分；`pnpm verify` / `pnpm test` 全绿，并新增会变红的 gate。

## 当前情况（审计摘要，详细证据在对应 change 的 design）

| 缺口 | 关键证据 |
|---|---|
| 术语 | `README.md:3`、`CONTEXT-MAP.md:8`、`docs/CONTEXT.md:5`、`distribution/spec.md:83`、`deployment/spec.md:456/489/492/506/524`、`_dist/安装手册.md:11,15` |
| 六轴 | `checks/gates/pack.mjs:23` 只做子串；`skippedBundles` 全仓库 0 次；`probes/e2e/README.md:4-6` 自述不是 gate |
| 生命周期 | `package.json:84-86` + `checks/gates/pack.mjs:28`；`setup.mjs:141-184`、`:249-258`；`uninstall.mjs:16-32,65`；`src/lib/init.mjs:13-67` |
| 数据卡 | `docs/design/80-case-data.md:10-18`（6 层）、`:21,27,128,168`（P2/P4/H）；`67:47-62`（6+2） |
| 文档形状 | pack `README.md` 无排障/默认 Plugins 页；`_dist/安装手册.md` 缺 4 段；`export-dist.mjs:149-236` 教 `.bin/bsim`；`market-index.mjs:136` 但 `market-index.json` 不存在 |
| 漂移 | `65-release.md:48`、pack `README.md:250`（ceiling）；`62:21`、`67:28`、`80:223`、`10:75`、`61:168`、`66:173`、`50-run-state:270`、`distribution/spec.md:13,44`（rename）；`67:213`（13 gates）；`deployment/spec.md:12-15` vs `setup.mjs:255-258`；卸载 3 vs 4 行 |
| 历史 | `_backlog/_archive` 23.5k 行 + `openspec/changes/archive` 29.3k 行；`README.md:119`、`67:143`、`80:286-288`、`decisions.md:98` 把 archive 当权威；`CHARTER.md:13-16` 的 owner `host-boundary/spec.md` 无此条 |
| 防复发 | 无 terms gate；无 spec-code 漂移测试；无「卸载成对」release 检查；无 manual 十段/七问结构检查 |

## 噪声清单（先找到，再退休）

规则：**同一个事实只留一个家**。下表每一行要么被替换、要么被删除、要么被生成器覆盖；没有“保留作为历史”的 live 例外（`docs/decisions.md` 的既有条目、`openspec/changes/archive/**`、`_backlog/_archive/**` 冻结，不算 live 噪声）。

| # | 噪声（不同说法/残留） | 位置 | 退休动作 | change |
|---|---|---|---|---|
| N01 | `plugin product` / `Plugin Product` / `插件产品` | `README.md:3`、`CONTEXT-MAP.md:8`、`docs/CONTEXT.md:5`、`distribution/spec.md:83`、`_dist/安装手册.md:11` | 统一为 `distribution` / `发行版`；手册由生成器改 | distribution-contract |
| N02 | `plugin-as-product` | `README.md:25,119`、`65-release.md:22` | 删除该框架名；状态与链接改写 | distribution-contract |
| N03 | `product profile` / `产品 profile` | `deployment/spec.md:456,489,492,506,524`、`66:58`、`spec-trace.md:47`、`tests/cli/setup.test.mjs:441`、`_dist/安装手册.md:92` | 改 `distribution profile`；测试名同步 | distribution-contract（spec/doc）；profile-ownership（测试） |
| N04 | `产品形态` | `_dist/安装手册.md:15` | 删除该标题，改为“六轴/支持路径” | distribution-contract |
| N05 | `data plane` / `data-plane` | `AGENTS.md:15`、`CONTEXT-MAP.md:49`、`67:1,5,143`、`62:82`、`80:231` | 改为 `bundle and data rules` / `deployment data`；67 整节删除 | distribution-contract（67/AGENTS）；docs-conformance（80） |
| N06 | `six data layers` + `6+2 planes` + `P2/P4/H-plane` | `80:10,21,27,128,168`、`67:47-62` | 两套分类全删；改为 80 的 10 列 per-fact 数据卡 | docs-conformance |
| N07 | `L2 topology` / `standalone = L2` | `66:6`、`CONTEXT.md:31`、`65:144` | 改“own-home deployment”；`L2` 只保留 `evaluation` 的评测面含义 | docs-conformance |
| N08 | engine **ceiling**（floor 与 ceiling 两说） | `65-release.md:48`、pack `README.md:250`；manifest 无 ceiling，17 条 peer 仍有 `<0.3.0` | 文档改 floor；peer 改 floor；`pack.mjs` 拒绝 ceiling | distribution-contract |
| N09 | `private: true` 旧说法 | `65-release.md:40` | 改 publish-clean；旧事实进 CHANGELOG | distribution-contract |
| N10 | `workspace/` rename pending（目录已是 `scaffold/`） | `62:21`、`67:28`、`80:223`、`10:75`、`61:168,169`、`66:173`、`50-run-state:270,285,286`、`distribution/spec.md:13,44` | 全改 `scaffold/`；spec 的 path 错字直接修 | docs-conformance |
| N11 | “13 gates” | `67:213` | 改 15（含 terms） | distribution-contract |
| N12 | `market-index.json` 死引用（文件不存在） | `_dist/安装手册.md:82`、pack `README.md:110-111`、`checks/release/export-dist.mjs:134` | 生成器：索引只在文件存在时写 Discover；否则写“首次发布后出现” | docs-conformance |
| N13 | 手册 §2.1 “建 profile”会启动 GUI | `_dist/安装手册.md:48`、`export-dist.mjs` 模板 | 加 `--dump-config`；说明是创建不是启动 | docs-conformance |
| N14 | 卸载行数 3 vs 4；卸载顺序自相矛盾 | `安装手册.md:171`、`66:94`、pack `README.md:152-155` | 统一 4 行（legacy）与“先 uninstall 再 remove”；新安装 0 行 | profile-ownership |
| N15 | 首用 workspace 两说（Documents vs `<home>/workspace-documents`） | `安装手册.md:185` vs `66:126-127`、`80:131` | 删 confinement 说法；改“Host Documents，页面再选项目” | profile-ownership |
| N16 | `bsim setup` 装包 + 写 4 行 profile | `66:54,57-64`、`安装手册.md:90-98`、`80` 部署表、`deployment/spec.md` 多条 | setup 只记录；装包交 host；4 行交用户 | profile-ownership |
| N17 | `node_modules/.bin/bsim` 作为用户入口 | `安装手册.md:97,119,167,183`、pack `README.md:127,155`、`66:76`、`export-dist.mjs:149,171,220,236`、`doctor.mjs:166-167`、`tag-smoke.mjs:64-65` | 改 `node <pack>/scripts/bsim/cli.mjs`；resolver 发现已装 pack | distribution-contract |
| N18 | 安装三元组 5 个载体、顺序互不一致 | `README:38-42`、`安装手册:47-72`、pack `README:81-93`、`66:39-45`、`65:35-39` | 单一事实源：68 + 生成器；README/手册只留短指针 | docs-conformance |
| N19 | live 文档把 archive 当权威 | `README:119`、`67:143`、`80:286-288`、`decisions.md:98`、`triggers.md:30` | 改指 decision/current spec；删除归档链接 | docs-conformance |
| N20 | 旧 FAQ 路径 `26_plugin-as-product` / `15-four-spaces.md` | `_backlog/_archive/research/2026-11-01-workspace-as-product/dsh-mechanisms.md:16-121` | 归档内修正或随裁剪移除 | docs-conformance |
| N21 | D20/T-006 旧模型写进每个 run | `scaffold/templates/run/reference/OPERATIONS.md:69`、`61:86` | 改指 D89/D90；T-006 已 re-scope | docs-conformance |
| N22 | `CHARTER` 的“第二入口”没有 owner、没有 gate | `CHARTER.md:13-16` 指向 `host-boundary/spec.md`（无此条） | owner 改 68 + distribution spec；`pack.mjs` 拒绝 bin | distribution-contract |
| N23 | 分类装置叠加（3 contexts / 11 layers / 6 layers / 6+2 / L0–L4） | `CONTEXT-MAP.md:1-9`、`00-index.md:33-47`、`10-architecture:8-36`、`80`、`67`、`evaluation.md` | 只留：3 contexts、六轴、数据卡；删 6 层/6+2/P2P4；L0–L4 只在 evaluation | docs-conformance |
| N24 | `Product` 当 pack 的层名 | `00-index.md:38` | 改 `Pack`；`Product` 只作 DSH 形容词 | docs-conformance |
| N25 | 归档 research 索引少算（37 vs 41） | `_backlog/_archive/research/README.md:75` | 修正计数；裁剪后重写 | docs-conformance |
| N26 | 手册 `runs/.<profile>.json` 由 profile 名拼出 | `export-dist.mjs:205,207,221` vs 代码硬编码 `bizsim`/`dsh-bizsim-pack` | 生成器改读事实源，不拼名字 | docs-conformance |
| N27 | `docs/spec-trace.md` 与 spec 的 requirement 名不一致（product profile） | `spec-trace.md:47` | 随 N03 同步 | distribution-contract |
| N28 | 旧事实“`--from-default-profile` 可当升级/修复”无警示 | `README:85`、`62:47`、`安装手册:45-48` | 明确 destructive reset、只用于首次/救援 | docs-conformance |

## 未决问题（已由本轮拍板，记录备查）

- **F1 目标形态**：B —— 发行版合规 + CLI 降级（不重写 run-protocol，不引入第二运行时）。
- **F2 `bin`**：去掉 package bin；数据 CLI 从 pack 路径调用；run 内 resolver 保留但不再是 PATH 依赖。
- **F3 profile 写权**：删除 setup 的 4 行写入；setup 只记录，不装、不建/不改 profile；uninstall 只删记录。
- **F4 历史**：选择性保留（STATUS/INDEX + load-bearing thread + 被引用文件），其余体量从 live 树移除；git 历史仍可追溯。
- **F5 vendor 基线**：本轮**不**升级 submodule（protected + 需要网络）；所有 26 派生断言标注「FAQ baseline rc.3；本仓库钉 rc.2」，并把 vendor bump 留作独立 protected change。
- **F6 词汇**：中文 canonical + English anchor，与 26 一致；退役词进 `docs/CONTEXT.md` 的 retirement register。

## 下一步

1. 开三个 change（见 Change map）：契约/术语、生命周期、文档一致性（含数据卡与历史）。
2. 先写会变红的测试，再实现；每个 change 附 Delivery Record 与 Deviation Register。
3. 归档前按 `openspec/config.yaml` 的顺序：`openspec:check` → D 行 → archive → index → STATUS → 关卡。

## 方案与取舍

- **一个发行版契约页（`68-distribution`）** 取代把六轴散在 4 篇 guide + 2 个 spec 的做法；67 只保留 plugin-publish 合同。取舍：新增一页，但删掉 3 套并行分类（6 层、6+2 面、L0–L4 的一部分）。
- **术语 gate 从代码列表读**，不靠 review；26 的做法已证明有效。取舍：需要维护一份 19 个词的列表，但任何回归当场变红。
- **去掉 bin 而不是拆独立包**：一个 publish unit 是仓库既有约束；拆包会引入第二个发布物和版本门。
- **setup 不写 profile**：代价是 dedicated/shared 的 workspace confinement 与 Lead/zh 默认值消失；补偿是 client 在创建 session 时显式传 `agentPreset`（DSH 推荐路径），workspace 由首屏选择，`documentsDirectory` 作为部署覆盖写进发行版文档而不是用户 profile。
- **历史选择性保留**：不删 `decisions.md`、不删 `STATUS/INDEX`、不删被 live 文档引用的 33 个文件；其余从树上移除，git 仍可查。

## 验收标准

| GAP | 落地物 | 会变红的证据 |
|---|---|---|
| 术语 | `68-distribution`、`docs/CONTEXT.md` 账本、`checks/gates/terms.mjs` | `tests/checks/terms.test.mjs`：仓库 0 命中；fixture 含 `plugin product` 时 gate FAIL |
| 六轴 | 68 的六轴表 + `distribution/spec.md` 新 requirement | spec-trace 行 + `tests/checks/distribution-contract.test.mjs`（68 含六轴与 owner 列） |
| 生命周期 | manifest 无 bin；setup 不写 profile；uninstall 只删记录 | `tests/cli/setup.test.mjs`：profile patch 字节不变；`tests/cli/uninstall.test.mjs`：patch 不变；`pack.mjs` 禁止 bin；`profile-smoke` 跑 uninstall→remove 后无产品行 |
| 数据卡 | `80-case-data.md` 10 列 per-fact | `tests/contracts/doc-contract.test.mjs`：10 列齐全、无 `six data layers`/plane 词 |
| 文档形状 | README 七问 + 手册十段 | `tests/checks/install-surface.test.mjs` / `manual-facts.test.mjs`：段落齐全、无 `.bin/bsim`、无死索引 |
| 漂移 | 全量替换 | `terms` gate + `pack.mjs` ceiling 检查 + `docs-links` |
| 历史 | 选择性裁剪 + 引用修复 | `research-shape` / `status-audit` / `spec-trace` 全绿；archive 文件数下降 |
| 防复发 | 新增 gate | 每个新 gate 有负测试（先红后绿） |

## Change map

- change_count: 3
- changes: distribution-contract, profile-ownership, docs-conformance
- why_this_many: 三个独立边界——契约/词汇（distribution 能力）、生命周期写权（deployment 能力）、文档与历史一致性（无 spec 的 tooling/docs）；每个都能独立审阅和回滚。
- not_split_because: 生命周期改动会同时改 spec、代码、测试与文档；再拆会重复改同一批文件。历史裁剪与事实漂移都是文档层，合并为一个 docs change 只需一次全量核对。
- landing_order: distribution-contract → profile-ownership → docs-conformance（契约先定，代码后改，最后清历史与事实）。

## 落地关联

- change: distribution-contract, profile-ownership, docs-conformance
- 结果: `pnpm verify` 15 gates PASS；`pnpm test` 843 pass；三个 change 已归档（2026-11-02-*）；D93/D94/D95 记录。
- 证据: `tests/checks/terms.test.mjs`（负例）、`tests/checks/distribution-contract.test.mjs`（六轴/无 bin/floor）、`tests/cli/setup.test.mjs`（setup 不写 profile/前置检查）、`tests/cli/uninstall.test.mjs`（默认不动 profile）、`tests/checks/manual-shape.test.mjs`（十二段/无 .bin/无死索引）、`tests/contracts/data-card.test.mjs`（10 列）、`tests/checks/archive-authority.test.mjs`（live 不引归档）。
- 偏差: vendor 基线仍 `dsh-v0.2.1-rc.2`，未升级到 FAQ 26 的 rc.3；升级是 protected change，本轮以文档标注基线并保留 pin。
- 证据口径: `terms` / `data-card` / `manual-shape` / `archive-authority` 有负例或 fixture；`setup` / `uninstall` 的 patch 字节断言未逐条保留第一次红跑记录（实现与测试同轮落地），绿跑与断言本身是证据。真模型 turn 与页面验收未跑。
- change: `distribution-contract` (archived 2026-11-02)
- change: `profile-ownership` (archived 2026-11-02)
- change: `docs-conformance` (archived 2026-11-02)

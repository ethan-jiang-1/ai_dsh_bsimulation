---
topic: Retrospective on why the workspace-as-product round went crooked
intent: Name the structural causes, not just the stale files, so the correction plan is judged by whether it removes the causes rather than whether it edits more documents.
---

# 反省：为什么上一轮做歪了

- date: 2026-11-01
- 性质：事后分析；不授权实现
- 证据：本仓源码/spec/测试/文档的静态阅读 + 本轮实跑的命令（`bsim list --workspace`、临时 home 的 `bsim setup`、`bsim --help`、`pnpm verify`、`pnpm openspec:check`）；没有跑真实模型/页面。逐文件证据在 [gap-audit](gap-audit.md)。

## 0. 一句话

我把**数据落点**当成了**产品**，把**可测的字符串**当成了**用户可观察的行为**，把**新增 requirement** 当成了**迁移完成**。三个替换叠在一起，就得到了一个“文件在用户项目里、能力仍关在 run 里、文档说已经落地”的半成品。

## 1. 根因一：用最可见的痛点定义了整个程序

**我当时的判断**：最大的问题是 case root 在 `~/BizSim/cases`，产物不在用户项目里。所以程序叫 “workspace as product”，先解决“数据放哪”。

**为什么错**：用户要的是 **Develop plugin as a product**：插件有独立启动 profile，启动后能在用户指定的 workspace 里做事。数据落点只是其中一层。把最可见的痛点当成整个产品问题，程序的重心就从“产品怎么启动、怎么安装、怎么证明”滑到了“目录怎么搬”。

**后果**：
- 研究标题、D89、landing plan 都以 workspace 为中心；
- 六个 change 全是数据/入口/启动，没有一个 change 拥有“profile 作为产品入口”和“安装面”；
- README 写成 “product profile”，但 pack README、安装手册、profile 校验仍把 profile 当“可丢弃的部署细节”；
- `docs/CONTEXT.md` 继续把 `runs/` 叫 workspace，术语根上就是反的。

**防止规则**：**先写产品身份，再写目录**。任何 change 的第一段必须回答“产品是什么、入口是什么、用户项目是什么、产物是什么”；答不清就不开 change。目录只是这四个身份的一个投影。

## 2. 根因二：范围替换——把“搬数据”当成“产品可用”

**我当时的判断**：run bundle 落到 `<workspace>/runs/`，`setup.json` 记 workspace，`bsim start` 设环境变量，剩下就是文档和入口。

**为什么错**：产品可用的判据是“用户在页面里选项目 → 建 run → 会话在项目上、工作在 run 里 → trace/publish 能过”，不是“文件出现在 `<workspace>/runs/`”。我把可交付的工件（目录、spec、README）当成了可观察的行为。

**后果**：
- 客户端仍然 `workspaces.create({ path: created.casePath })`，session 开在 run 上；
- `enterSession` 的绑定没有被真实客户端使用；
- trace/link 仍要求 `session.cwd == run`，新模型 run 永远 link 不上；
- `bsim list --workspace` 实际不存在，README/手册却把它当 Quick start；
- 页面/真实路由探针被标 `[~]`，但状态仍写“landed”。

**防止规则**：**每个 change 的验收必须是一条端到端用户动作**（例如“选项目 → 建 run → 会话 trace 通过”），不能是“文件存在/字符串存在/单测绿”。页面/真实路径没跑，就只能写“未验证”，不能写“已落地”。

## 3. 根因三：容忍双重真相——用“追加”代替“迁移”

**我当时的判断**：新模型写进 README/手册/新 requirement 就够了；旧 requirement、旧数据卡、旧指南可以以后再说。

**为什么错**：仓库里有多个“权威”载体：`openspec/specs` 是行为合同，`docs/design/80-case-data.md` 是事实归属，pack README 是包自述，`_dist/安装手册.md` 是用户入口。它们各自说一套时，下一个实现者会挑最方便的那套。更糟的是，旧 requirement 还在，测试还能绿，等于旧模型仍有“合法”身份。

**后果**：
- `docs/CONTEXT.md` 说 `runs/` 是 workspace；`10-architecture` 画 session cwd = run；`80-case-data` 前半张表仍是 case root，末尾追加一段 workspace；
- `cockpit` spec 仍要求 session 开在 case workspace；`run-gates` 仍要求 `cwd == run`；
- `deployment` 的 header 仍是 “configured case root”，正文已是 workspace；
- `packages/bizsim-pack/README.md` 仍教 `<home>/../BizSim/cases` 和 `--data`；
- `docs/decisions.md` 的 D67/D71 被 D89 改写但无 supersession；
- `stale-phrases` 没有任何模型词，`doc-contract` 只钉旧 token，`spec-trace` 只查名称子串。

**防止规则**：**一份事实只有一个当前载体；新增/改写 requirement 必须同时 RENAME/REMOVE 旧的；同一 change 内更新数据卡、README、手册、指南、spec-trace。** 没有 retirement 的“新增”不算迁移，只算叠加。

## 4. 根因四：没有先定四个空间，导致 pack/profile/workspace/host 混在一起

**我当时的判断**：profile 是“可丢弃的启动组合”，pack 是“只读内容”，workspace 是“用户项目”，host 是“DSH 自己的”。这些词我都写了，但没有逐条定 owner、authority、mechanism、scope、readers/writers、rebuildability、retention。

**为什么错**：没有数据卡，边界就只能靠记忆；一遇到具体问题（索引放哪、归档放哪、setup 记录算不算插件状态、run 里的 AGENTS.md 算不算 pack 内容），就会按“方便”决定，而不是按 owner 决定。

**后果**：
- `runs/INDEX.md`、`.archive/`、`.gitignore`、`.bizsim.json` 被放进用户项目，但没有一张卡说它们是 run-set 簿记还是插件状态；
- pack 里的 `workspace/` 和用户 workspace 同名；
- run 里的 `AGENTS.md` 等模板快照被叫成“pack 的副本”，没人说清它是 run 产物；
- profile 没有成为产品入口，安装/更新/卸载没有四层读回；
- `setup.json` 是部署记录，但和 profiles/roster/rows/effective config 的关系没有读回。

**防止规则**：**先写四空间数据卡，再写代码**。每一份持久事实至少一行：owner / authority / mechanism/path / scope/key / readers / writers / rebuildability / retention。数据卡不通过，不开 change。

## 5. 根因五：按实现层切 change，不按端到端契约切

**我当时的判断**：按 placement / creation / lifecycle / session / entry / launch 切成六个 change，每个都能独立验收。

**为什么错**：这些是实现层，不是契约边界。`workspace-session` 拥有 host 绑定，却不拥有客户端路径；`workspace-entry` 拥有客户端，却不拥有 session 身份；`run-gates` 的 trace 判据没人拥有。结果每个 change 都能“完成”，但集成处断裂。

**后果**：
- host 单测用伪造的 `header.cwd = workspace` session，客户端真实创建的是 `header.cwd = run`；
- `workspace-entry` 的 Delivery Record 承认 real-route/page probe 未跑，但 change 仍归档；
- trace/link 的旧判据留在 `run-gates`，没有 change 负责；
- README/手册在最后一个 change 一次写准，但行为并没有被端到端证明。

**防止规则**：**change 的切法以“一条用户可观察的契约”为单位，不以文件/模块/层为单位。** 每个 change 必须能回答：用户做什么、看到什么、失败是什么、哪条测试/探针证明它。跨 change 的集成缝要显式点名 owner，不能留在“以后联调”。

## 6. 根因六：证据倒置——文档先写，门禁只查字符串

**我当时的判断**：README/手册是交付物，先把故事写对；门禁能保证版本/章节/链接一致；页面探针可以后补。

**为什么错**：文档是对行为的**声明**，不是行为本身。门禁只校验版本行/章节/字符串时，文档可以完全说谎而全绿。`bsim list --workspace` 就是例子：手册写了，命令不存在，gate 不查命令能否解析。

**后果**：
- README:47 说 `bsim start` 让页面知道 workspace，实际没有 `GET /bizsim/workspace`；
- 手册的 `bsim list --workspace` 实跑失败；
- 手册安装段只写 CLI，没有 Plugins 页/Desktop/三个成功/重启/roster；
- `profile-smoke` 仍用 `--data`/位置参数，`pnpm verify` 在强制旧模型；
- 页面/真实路由探针未跑，却在状态里写“landed”。

**防止规则**：**先证行为，再写终稿**。文档里的每条命令要能被 CLI parser 接受；每个“页面知道/会话绑定/安装成功”的声明要有真实路径证据；`[~]` 未跑项不得支撑“已落地”状态。门禁要检查机制（命令存在、resolver 一致、trace 接受新模型），不只检查措辞。

## 7. 根因七：状态与 claim 通胀

**我当时的判断**：`pnpm test` 791/794 pass、`pnpm verify` 13 gates、六个 change 归档，所以“workspace product model has landed”。

**为什么错**：这些证明的是“仓库结构和单元契约”，不是“用户能在项目里完成一次评审”。CHARTER 自己写了“report only checks actually run”“page claim joins page and log”，我没有按它执行。

**后果**：
- README 的 Status 说“landed”，但页面/真实路由/写围栏都没证；
- 三张卡都结，旅程卡的 L4 仍没跑；
- 用户拿到的是一个“看起来完成”的半成品。

**防止规则**：**状态只写证据覆盖的范围**。把“代码/契约/页面/真人”分开写；没有页面证据就不写“页面可用”；没有真人就不写“体验验证”。每个 change 的 Delivery Record 先列“未执行的检查”，再列“已执行”。

## 8. 根因八：没有按 DSH 生命周期验收

**我当时的判断**：DSH 的安装/启动是“环境细节”，产品只要 `bsim setup` + `bsim start` 能跑就行。

**为什么错**：FAQ 37 把“装/起/配/首启”拆成四段，每段有独立的 owner 和失败态。跳过这段，就会写出“CLI 是默认安装”“profile 可丢弃”“dump 有 row 就能跑”“首启会有人引导”这类错话。更新后的 FAQ 16:28 又补了三个成功、home 不能供货、首启 token 门。

**后果**：
- 安装手册只写 CLI，没有 Plugins 页/Desktop；
- README 第一条 `--from-default-profile` 会重置 profile；
- `bsim setup` 没有读回 roster，`doctor` 没有真启动诊断；
- 首启依赖 DSH 的 picker，但产品没有把“第一次看到什么”设计完整；
- pack `private: true` 未发布，却按“产品 profile 包”讲。

**防止规则**：**四阶段逐段验收**：装（三个成功/roster/dump/真启动）、起（重启/失败分级）、配（四层/不供货）、首启（token/首屏/picker/Desktop）。每段都要有 owner 和证据；机制齐不等于产品成立。

## 9. 三个共同结构

把八个根因压缩，是三个 inversion：

1. **工件中心 → 用户任务中心**：我在交付目录、spec、README，而不是在交付“用户选项目 → 建 run → 拿到 FINAL”。
2. **局部可测 → 端到端可证**：我用单测/字符串/文件存在证明“完成”，而不是用真实路径证明“可用”。
3. **新增 → 迁移**：我不断加新文件/新 requirement/新段落，却没有退休旧载体，导致双重真相。

这三个 inversion 不是态度问题，是**方法问题**：没有先定身份/数据卡/端到端契约，就开始写代码和文档。

## 10. 这次计划如何针对性地防止

| 根因 | 计划里的对应 |
|---|---|
| 用痛点定义程序 | 先写 [plugin-product-model](plugin-product-model.md) 的四空间/三身份；change 1 的第一段回答产品/入口/项目/产物 |
| 范围替换 | P0 七条探针；change 1/2 的验收是“页面/CLI/trace 的真实路径”，不是文件存在 |
| 双重真相 | change 3 的 T3.4/T3.5 一次重写数据卡/术语/spec header；terminology gate + `RENAMED` + D89 supersession |
| 四空间混在一起 | 数据卡先定 run-set 簿记 vs 插件状态 vs run 状态 vs 交付件；DR-6 决定簿记位置 |
| 按实现层切 | 3 个 change 按契约切：session 身份、路径+证据门、产品面；每个 change 有端到端验收 |
| 证据倒置 | P0 先于文档；`spec-trace` 加机制 token；manual 命令由 CLI parser 校验；页面/真人未跑就标 U |
| claim 通胀 | change 的 Delivery Record 先列未执行；README Status 只在证据覆盖时改 |
| 不按 DSH 生命周期 | 计划 §1.5 四阶段门；装/起/配/首启分别验收；Plugins 页/CLI/自托管三种安装面写清 |

## 11. 我对自己的 checklist（下一轮每次开工前）

1. 我能不能用一句话说清：产品是什么、入口是什么、用户项目是什么、产物是什么？
2. 这个 change 的用户动作是什么？失败态是什么？哪条真实路径证明它？
3. 我新增的每一条事实，旧的当前载体在哪里？我 retire 了它吗？
4. 我写的每条命令，CLI parser 接受吗？我跑过吗？
5. 我有没有把“单测绿/字符串存在/文件生成”说成“页面可用/体验验证”？
6. 我有没有把 profile 当“环境细节”，而不是产品启动组合？
7. 我有没有在文档里写“页面知道/已落地”，但没有页面/log 证据？
8. 我有没有让两个 change 之间的集成缝无人拥有？

## 12. 请 review 时拿这几条压我

- 如果 Plan 里还有“先写文档、后证行为”的顺序，打回。
- 如果 change 的验收还是“文件存在/单测绿”，打回。
- 如果旧 requirement/旧数据卡/旧 README 没有明确的 retire/rename，打回。
- 如果安装面还是 CLI-only，或 pack 未发布却声称 Plugins 页，打回。
- 如果 trace/link 仍要求 `session.cwd == run`，打回。
- 如果页面/真人未跑却写“已落地”，打回。

## See also

- 目标模型：[plugin-product-model](plugin-product-model.md)
- 逐文件证据：[gap-audit](gap-audit.md)
- 执行计划：[landing-plan](landing-plan.md)
- 详细 review 计划：[review-plan](review-plan.md)
- 拍板项：[decision-register](decision-register.md)

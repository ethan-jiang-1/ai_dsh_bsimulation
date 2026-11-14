---
topic: notes-discipline-borrow
intent: 把 DSH notes 的目录、状态与流程纪律逐项对照到本仓，判断哪些已经借到、哪些漏了、哪些不该照搬
---

# Notes 纪律对照：我们借到的是骨架，缺的是三条维护纪律

> 基线：本仓工作树 2026-11-13（含未提交改动）；上游为 DSH 的本地 checkout（路径不入库，见 `dsh:` 引用）。
> 本文用 `dsh:` 前缀指上游路径（例如 `dsh:scripts/agent-note-tree.ts:67`），避免与
> 本站同名目录混淆。上游引用都对着源文件复核过，不依赖
> `_digested/development-flow/` 的转述；两者的差异见 §1。

## 0. 一句话

**骨架已经借到了，而且有几处比 DSH 更硬；漏掉的是三条「语料变老之后才付费」的维护纪律。**

- **借到了**：两个轴、闭集、每状态骨架、状态门禁、closeout、归档、review、回写阶梯、
  链接代替叙述。我们还在这些地方加了 DSH 没有的机器检查（内容占位、双向 capability 映射、
  delivery record、archive-not-authority）。
- **漏掉了**：① issue 没有便宜的「不」，`已结` 把「做完了」和「决定不做」揉成一个终态；
  ② research 题的第三层没有闭合，门禁只读题目录根，嵌套材料对契约不可见；
  ③ `docs/decisions.md` 没有维护契约，决策既被就地改写、又有两套并存的 supersession 写法。
- **不该照搬**：哈希封印、路径即状态、第四层分类、双语三件套、存在性门禁、
  「proposed→implemented 改写整篇」。理由与测量见 §7。

一句话的判断是：**DSH 建的是「决策语料库」，我们建的是「交付账本」。** 交付账本更擅长回答
「落了没有」，更不擅长回答「为什么没做」和「这条还作不作数」。三条缺口就是这两问的代价，
每一条都可以只补纪律、不搬语料库。

**位置不动。** DSH 的 notes 目录留在它原来的位置，不归本文搬；本仓也不新建 `notes/`、
不迁移 `_backlog/`、不把 issue 改成目录状态。借的是思想——状态怎么走、拒绝为什么便宜、
深度为什么要闭合、决策索引怎么维护——不是具体位置。

## 1. 先校正三处：digest 不是 spec

在照搬之前，把 `_digested/development-flow/` 的说法对着源文件核了一遍。以下三条如果直接
当规则抄，会抄出 DSH 自己都没有的门禁：

| digest 的说法 | 源文件的实际 | 对我们的含义 |
|---|---|---|
| 文件名「必须以动词开头」「不带状态词」是命名法 | `dsh:.agents/notes/README.md` 只规定 `yyyy-mm-dd-topic` 形状与日期语义；`dsh:scripts/agent-note-tree.ts:75` 的正则允许任意词。没有门禁 | 这是**观察到的习惯**，不是规则。可以当新 change id 的风格提示，不能当 gate，更不能改名历史 |
| 「归档层只有三处写死前缀」「只有五处认得归档层」 | 实际是 5 个脚本 / 6 处字面量（`verify-concrete-terms`、`verify-public-repository-links`、`verify-repository-references`、`verify-no-unknown-casts`、`translation-pairing` 两处） | 「排除逻辑有多份副本」这件事比 digest 说的更严重；但这不是我们要借的东西，只是提醒别把「一处排除」当成既有事实 |
| 四项处置、字数与判定「完全不相关」 | skill 是六条处置（implemented 删/留/归档、proposed 永不归档、rejected 留/删）；原文只说「size is not the test」，校准样例里 628 词的 keep 仍在 533 词的 delete 之上 | 借「体积不是判据」这条**原则**，不要借「完全不相关」这个**统计断言** |

校准的结论比上面三条更重要：**借纪律时，要读拥有这条规则的文件，不要读摘要。** 本专题的
其余部分都按这个标准写；不能回答「哪份源文件改掉后这句话变假」的判断，不进结论。

## 2. DSH 的形状（只列与本仓可对照的部分）

| 元素 | 源文件里的规则 | 为什么它成立 |
|---|---|---|
| 两个轴 | `{lifecycle}/{class}/file.md`：lifecycle = 3 个活跃态 + 特判的 `archived`；class = 6 个闭集（`dsh:scripts/agent-note-tree.ts:12,19`） | 路径即元数据：找「活跃的架构决策」是一个目录名，不需要索引 |
| 深度钉死 | 严格等于 3 段（`:67`）；多一级报 `got depth 4` | 多一层就要多一套闭集与校验；否则 walker 看不见的文件会成为「沉默的语料」 |
| 每态义务 | `proposed` = Problem/Proposal/Acceptance/Risks；`implemented` = Problem/Decision/Consequences；`rejected` = Problem/Proposal；`## Problem` 必须是第一节（`dsh:scripts/verify-agent-note-format.ts:29-33,68`） | 状态不只是标签，它决定正文该用什么语气、哪些章节不许出现 |
| 便宜地拒绝 | `proposed → rejected` 只在 `Status:` 行加一句理由、正文冻结；**永不归档提案**（`dsh:.agents/skills/dsh-archive-agent-notes/SKILL.md:25`） | 拒绝要便宜，否则人会把过期提案「先放着」，提案区缓慢腐化 |
| 昂贵地落地 | `proposed → implemented` 要把 Proposal 改写成现在时的 Decision，把 Acceptance/Risks 折进 Consequences，删计划（`dsh:.agents/skills/dsh-code-review/SKILL.md:55`） | 声称「已落地」要比「想做」贵，这样 active 区才可信 |
| 决策只读、事实常新 | implemented note 的事实随代码更新；**撤销决定要写新 note 并交叉链接**，不得把旧 note 改成相反结论（`dsh:.agents/notes/implemented/AGENTS.md:7,13`） | 同时防止两种腐化：文件变陈旧，以及有人悄悄把 ADR 改成相反结论 |
| 忘记 | 判据是「决策是否已完成、理由是否还可能指导未来、是否仍有历史价值」；明文排除字数、年龄、配额（`dsh:.agents/notes/README.md:38`） | 三个便宜的代理指标都与「还会不会指导工作」没有因果关系 |
| 封印 | 归档正文逐字节不可改；`manifest.json` 只增不改；唯一例外是硬编码的具名哈希对（`dsh:scripts/archived-agent-notes.ts:192`） | 冻结层越硬，活跃区越敢删；历史不会因为「不再有用」而消失 |
| 回写 | note / doc / skill / 常驻规则 / 门禁五级；**存在性没有门禁**，机械/本地改动明文豁免（`dsh:.agents/notes/README.md:46,48`） | 「这次改动该不该写」与「理由好不好」都不可机械判定；用事后归档控制成本 |
| 执行时机 | 活跃区靠 `doc-sync` 的 leaf 门禁；冻结层另有一道 `pre-commit` 钩子（`dsh:lefthook.yml:13-15`） | 冻结层比活跃区更硬，而且硬在不同机制里 |

这十条里，真正「非借不可」的不是目录树，而是**三种不对称**：拒绝比落地便宜、决策比事实只读、
冻结比活跃更硬。本仓在第二、三条上换了实现，第一条则整个漏掉了。

## 3. 逐项对照：借了 / 改了 / 更强 / 缺了 / 不借

| DSH 元素 | 本仓载体 | 判定 | 差异与证据 |
|---|---|---|---|
| 两个轴 | `status` × `pool`；终态由位置（live / `_archive/<pool>/`）表达 | **借了，换了轴序** | DSH 以生命周期为主轴、class 为副轴；我们以 pool 为主轴、位置只表达终态。对交付账本更自然：`backlog:status` 先问「有哪些活的」 |
| 闭集 | `STATES`/`TERMINAL`/`REVIEWED`（`checks/backlog/card.mjs:16-34`）；type、severity、seam、capability 都是闭集 | **借了，且部分更强** | capability 表有双向测试（`issues-to-openspec` Step 2）；状态表目前只有代码一份权威，手册是散文，见 §5.4 |
| 深度 3 | research：`shelf/thread/material`；材料要求平铺 | **只借了一半** | `checks/gates/research.mjs:43` 的 `materialsOf` 只读题目录根；嵌套目录被静默忽略，`tests/checks/research-shape.test.mjs:151` 的合规样例甚至写入 `candidates/kept.md` 与 `shot.png`，期望 `ok: true`；gate 对任何子目录都不表态 |
| `INDEX.md` 禁令 | 归档 `INDEX.md` 由 `openspec:index` 生成；research shelf 索引手写、门禁只查「索引要点到每个题」 | **借了，但只有单向** | `checks/gates/research.mjs:74` 只查「盘上有、索引没提」；不查「索引提了、盘上不存在」 |
| 每状态骨架 | 三份模板 + `checkCardShape` + `checkChangeShape`；占位符、空章节、`pending` 都红 | **借了，明显更强** | DSH 只查标题在不在；我们查内容是否为空、引用是否解析、delta 是否超限、证据是否真的采到 |
| 提案期禁行 / 时态 | 未借；用「card = intent、change = contract、spec = 事实」分层代替 | **故意不同，成立** | card 归档时保留 `验收标准` 不是缺陷：它从来不是「当前事实」，`## 落地关联` 把它钉到 change；spec 才是现在时 |
| 便宜的拒绝 | issue 没有 rejected；bug 有 `不修` | **缺了（issue）/ 闲置（bug）** | 47 张归档 issue 全是 `已结`；35 张归档 bug 全是 `已修`，归档里 0 张 `不修`。见 §5.1 |
| 改写整篇 | 不借；change 吸收决策，card 原地留在 intent 层 | **故意不同，成立** | `_backlog/methods/issues-to-openspec.md` 明说「card 不移动、不重写、不粘贴」；缺的是拒绝边，不是改写边 |
| Alternatives 强制 | `design.md` 的 `## Alternatives` + gate 查非空；`none: <reason>` 合法 | **借了** | 与 DSH 的「没有它就会 re-litigation」同源；内容质量仍靠 review，不假装是机器判断 |
| 忘记四分法 | 卡片在 closeout 时机械归档；没有「值不值得留」的语义判定 | **不适用（卡片）/ 缺（决策索引）** | 卡片是工作项，终态即归档；真正会积成语料的是 `docs/decisions.md`（135 行），而它没有 retention 或 supersession 契约。见 §5.3 |
| 哈希封印 | 未借；用 `tests/checks/archive-authority.test.mjs`（归档不得成为现行权威）+ STATUS 双向审计 + git 历史 | **故意不借，有测量支撑** | 归档后有 16 个提交改过 change 文档、24 个提交改过归档卡（补日期、脱敏、修链接、补证据）。字节封印会制造大量具名例外；语义封印已经覆盖真正的风险。见 §7.1 |
| 回写阶梯 | card → design → spec → guide/decisions → AGENTS 规则 → 门禁；`protected` change 的 `decision_id` 必须解析 | **借了，且更强** | 我们不假装能查「该不该写」；但 `protected` 的决策行有硬解析，模板也把 `docs + decision entry` 列成任务 |
| 执行时机 | `dev/hooks/pre-commit` 跑 `verify:fast`；pre-push 跑 `verify` + `test`；CI 再跑 coverage | **借了，且更硬** | DSH 的活跃区门禁是 `doc-sync` 脚本，冻结层才进 git hook；我们的结构门禁本身就在真钩子里 |
| 命名 | `YYYY-MM-DD-<slug>`；stem 不可变；归档不改名；日期 = 首开日 | **借了形状，不借「动词开头」** | live 卡的文件名日期与 `opened` 目前一致，但没有门禁（DSH 也没有）；动词命名是习惯，不是规则 |
| 链接代替叙述 | `docs-links` 覆盖 live card / research / methods；归档目录显式排除（`checks/gates/docs-links.mjs:47`） | **借了，且排除写在一处** | DSH 的归档排除散在 5 个脚本 6 处；我们集中在一处，代价是「归档里的断链永远不会红」——这是刻意的，不是保证 |
| 双语三件套 | 不适用；cockpit 文案有 zh/en 键对齐的独立门禁 | **不借** | 我们没有文档级双语契约；把 UI copy 的 gate 与 note 的 pairing 混为一谈会造出第二套权威 |
| 三层命令文件 / 管辖权对偶 | 根 `AGENTS.md`、`_backlog/AGENTS.md`、`openspec/AGENTS.md`、各 pool README、`60-intent-carriers` 的「Not」列 | **借了** | 每个文件只回答自己那段问题；`docs/` 写现在、design 写为什么、card 写意图、archive 写历史 |

## 4. 我们比 DSH 强的地方（别为了「对齐」而降级）

这一节不是自我表扬，而是防止下一轮「借鉴」把已有的硬检查换成 DSH 的散文版：

1. **状态骨架查内容，不只查标题。** `checkCardShape` 会查 `待落地` 的三个章节是否有真内容、
   `修就绪` 的根因、`已修` 的修复关联、`已结` 的 landing line、review 字段是否只在终态出现。
   DSH 的 format gate 只保证标题不在 implemented 里出现；`## Decision` 是否现在时、内容有没有
   真的折进去，没有检查。
2. **引用必须解析。** `source_issue`、`carried_issues`、`fix`、`decision_id`、`capability` 都是
   双向解析的；DSH 的交叉链接靠 review 和 `verify-md-links`，没有「change 必须指向一张就绪卡」
   这种结构检查。
3. **delta 有上限。** 2 个 capability / 4 条 A+M requirement / 6 个 block；DSH 用「一个 note
   一篇决策」表达同类约束，但没有把「这次 change 是不是一个 programme」做成红绿灯。
4. **交付记录是字段级的。** `影响面`、`验收面`、`证据等级`、`实际跑了什么`、`证据坐标`、
   `先红检查`、`未执行的检查` 都有 gate；`uncollectedEvidenceErrors` 会把「所有 task 都勾了
   但证据写 not collected」判红。DSH 的 note 没有等价物。
5. **bug 的遗漏闭环。** `本该红的检查` + `永久回归: <file> :: <title>`，gate 会去文件里找标题。
   DSH 的 note 体系没有「这次漏出该由哪道检查兜住」的结构化字段。
6. **归档不是权威，是机器判据。** `archive-authority.test.mjs` 禁止 live 页面把归档卡当现行
   理由；`status-audit` 查 STATUS 行 ↔ proposal banner ↔ D-id ↔ 链接。DSH 的「冻结层不是现行
   权威」主要靠散文与封印，不查引用方向。
7. **review 是 guard，不是状态。** review 字段只在终态合法，level 由 change class 推导；
   `protected` 必须有 `human:` approver 与可解析的 D 行。DSH 的 PR review 是 skill 里的流程，
   没有字段级约束。
8. **真钩子。** 我们的 pre-commit 是 git hook，跑结构门禁；DSH 的活跃区门禁是 `doc-sync`
   命令，冻结层才进 hook。说「DSH 在提交时拦得更早」是不准确的。

这些检查有一个共同点：**它们都在「形状」和「可解析性」上做文章，没有一条在评判判断。**
这正是 `openspec/config.yaml` 的 admission check 说的「a gate that judges judgment」反模式。
下一轮借鉴要继续守这条线。

## 5. 值得补的三段

### 5.1 缺口 A：issue 没有便宜的「不」

**DSH 怎么做。** `proposed → rejected` 是一个最小化操作：把 `Status: proposed` 改成
`Status: rejected — <一句话理由>`，正文一个字不改，三件套一起搬，重录 sidecar
（`dsh:.agents/notes/README.md` 的 Archiving and deletion 一节；`dsh:scripts/verify-agent-note-format.ts:22-26`
只查状态行语法）。设计意图写在 skill 里：提案不再值得推动时**驳回它，永不归档提案**
（`dsh:.agents/skills/dsh-archive-agent-notes/SKILL.md:25`）。理由写得好不好没有检查——这是
刻意的，因为「拒绝要便宜」。

**我们怎么做。** `STATES.issues = ['推敲中', '待落地', '需要人', '已结']`
（`checks/backlog/card.mjs:16-20`）；`已结` 是唯一终态，且必须归档。`已结` + 0-change 可以让
一张卡以 `- change: none (<reason>)` 关闭；gate 只要求「有理由」，不区分「直接改掉了」和
「决定不做」。结果是：

- 47 张归档 issue 全部是 `已结`，没有一张记录过「不采纳」；
- 20 张归档 issue 用了 `change_count: 0`，但 `change: none` 的理由全是 `direct:` /
  `decision:` / `documentation-only:` / `covered by`，没有一条是「这个提案被否了，因为……」；
- bug 侧有 `不修`（`STATES.bugs`），但 35 张归档 bug 全是 `已修`，归档里 0 张 `不修`。

**失效模式。** 不是「有人想拒绝时无法操作」——0-change 的 `已结` 已经能关；而是
**账本无法回答「我们考虑过什么、为什么没做」**。当同一个想法第二次被提出时，读者只能看到
一张 `已结` 卡和一句 `change: none`，无法区分它是「已经做完了」还是「当时判断不值得」。
DSH 的 rejected 语料很小（digest 的矩阵是 8 篇，未重新点数），但 8 篇里有 7 篇是
simplification——「我们差点删掉 X」正是最容易反复重提的一类。价值不在数量，在**防复发**。

DSH 还给 rejected 一条保留条件：只有当输掉的提案仍是一个「诱人的错误」时才留，否则删掉整只
三件套（`dsh:.agents/skills/dsh-archive-agent-notes/SKILL.md` 的保留条件）。我们如果加
`不采纳`，理由应该写成「未来什么条件下它会重新变得合理」，而不是「当时为什么没做」——
前者防复发，后者只是日记。

**最小改法（不搬目录）。**

- 加终态 `不采纳`（与 `不修` 对仗；备选 `已否`），允许从 `推敲中 / 待落地 / 需要人` 进入；
- 终态即归档，和 `已结` 同一条 `backlog:move` 路径；不要求 `## Change map`，不要求 change；
- 正文冻结，只在题头加一行 `> 不采纳：<一句话理由>`；gate 要求这行非空；
- review 级别对齐 `不修`：`review: user|skipped`，`agent` 不允许单独否掉一个提案；
  `skipped` 必须带 note；
- `openspec:new` 已经只收 `待落地`，不用改；`backlog:status` 会自然显示这个状态。

**成本。** 一个 process change，约 10 个文件：`card.mjs`、`move.mjs`、`openspec.mjs`、
`_backlog/AGENTS.md`、`_backlog/README.md`、`issues/README.md`、`60-intent-carriers`、
`issues-to-openspec` 的 stop condition、issue 模板（可选 banner）、三份测试。不改产品行为，
`skip_specs: true`，class `contract`。

**可证伪。** 如果未来半年一张 `不采纳` 都没有，说明这个团队的规范是「记录下来的想法都会落地」，
这个状态就是装饰。但即使如此，**第一次出现拒绝时**，那行理由就是账本里唯一能防复发的记录；
DSH 自己的 rejected 也只占语料不到 1%（digest 矩阵），却不影响它被写进生命周期。

### 5.2 缺口 B：research 题的第三层没有闭合

**DSH 怎么做。** `agent-note-tree.ts` 对深度用等号：任何不是恰好三段的路径都报
`expected {lifecycle}/{class}/file.md (got depth 4)`（`dsh:scripts/agent-note-tree.ts:67`）。
理由写在源码注释里：多出来的目录会让文件「invisible to the walk below」。所以 DSH 宁可
放弃第四层，也不允许「分类之外还有一套没人校验的排布」。

**我们怎么做。** research 题恰好是三层：`_backlog/research/<thread>/<material>.md`。题名页
契约是「材料一律平铺在题目录下，材料表逐份点名」。但 `checks/gates/research.mjs:43` 的
`materialsOf` 只 `readdirSync` 题目录根并筛 `.md`；子目录既不被读、也不被拒。
`tests/checks/research-shape.test.mjs:151` 的合规样例甚至显式写入
`candidates/kept.md` 与 `shot.png`，期望 `ok: true`。README 里的「资产子目录按内容命名、
只在 ≥2 个文件同组时才建」因此只是散文，不是判据。

**失效模式。** 一个 `2026-xx-xx-topic/analysis/raw.md` 或 `notes/` 目录不会被题名页点名，
也不会被 gate 发现；它既不是材料，也不是资产，是一份**契约看不见的文件**。等它长到第二份、
第三份，读者会以为题目录是权威清单，而实际上有另一个未被点名的层。今天盘上**没有任何嵌套
目录**，所以这是潜在缺口，不是现症；但 DSH 把深度钉死的理由正是「潜在缺口一旦出现就不可见」。

**最小改法。**

- 走一遍题目录树；只允许一个**闭集**子目录：`candidates/`（草稿，不是材料）、
  `diagrams/`、`ux/`（资产组）。其他目录直接报 `unknown thread subdirectory`；
- 题目录根以外的 `.md` 只有在 `candidates/` 下才合法；资产组要求 ≥2 个文件
  （与 README 的「≥2 才建」对齐）；
- 索引补反向检查：shelf README 里点到的每个 `<thread>/` 必须解析到目录；
- README 把「资产子目录」的允许集合写成闭集，不再用「按内容命名」这种开放措辞。

**成本。** 一个 `skip_specs` 的 tooling change，约 40 行 gate + 4 个负例测试 + 两处 README。
没有状态变化，没有新载体。

**可证伪。** 如果某个真实研究题需要 `evidence/raw/<source>.md` 这种层级，说明闭集选错了；
那就加一个**声明式**的 `assets/` 组，并在题名页点名，而不是放开自由目录。关键是
「要么拍平，要么闭集」，不能保留一个「gate 看不见」的中间态。

### 5.3 缺口 C：决策索引没有维护契约

**DSH 怎么做。** implemented note 有两条同时成立的义务：事实随代码保持最新、就地改写；
**决策本身只读**，撤销要写新 note 并交叉链接（`dsh:.agents/notes/implemented/AGENTS.md:7,13`）。
归档时 `Status: implemented` 保持不变，只加一行 `Archived:`——**归档是位置，不是状态**
（`dsh:scripts/archived-agent-notes.ts:121-128`）。所以「这条决定被推翻了」永远是一条**新记录**，
不是对旧记录的悄悄改写。

**我们怎么做。** `docs/decisions.md` 是我们的 `implemented/` 类比：135 行、一行一条、明确
「index, not a second authority」，理由在 archived change 的 design。问题是它同时允许两种
supersession 写法：

- 行内：6 行在「Why / where」里写 `Superseded by D84` 一类；
- 底部：`## Superseded / amended` 有 14 条 D 项目的 `- **D<n>** ...` 条目；
- 两者没有交叉检查。`checks/openspec/status-audit.mjs:91-104` 只审 `STATUS.md` 的
  supersession 行 ↔ proposal banner ↔ successor D-id，**不审 `docs/decisions.md` 自己**。

git 历史里 `docs/decisions.md` 有 63 行 `-| D` 的删除（含改链接、改措辞、重排，不全是翻案）。
也就是说：**这张表是可改写的**。作为「index」这没问题；但当一个读者问「D31 还作不作数」，
他只能读那句散文，无法从结构上区分「编辑性修正」与「决策被推翻」。随着行数增长，这个歧义
会变成实际的误读成本。

DSH 的「180 篇之后 browse 失效、只能 grep」在这里不直接适用：我们是一张 135 行的表，浏览
仍然可用；失效点不是**找不到**，而是**看不出哪一行已经失效**。这也是为什么补的是 supersession
标记，而不是索引或目录。

**最小改法（二选一，不要两套并存）。**

- **轻量**：把底部 `## Superseded / amended` 定为唯一记录；行内不再写 supersession，
  改为在该行点名。加一个测试：节里点到的每个 D-id 都在表中存在；表中被标为
  superseded/amended/void 的行（保留一个最小标记）必须在节里出现；每个 successor 解析。
  一次性把 6 条行内写法迁到底部。
- **结构化**：给表加一列 `Status`（`active | superseded by Dn | amended by Dn | void`），
  让 `STATUS.md` 的 successor 检查同时读这一列。代价是 135 行的一次性填充，收益是
  「还作不作数」变成一个可查询字段。

**成本。** 轻量版约 30 行测试 + 一次 6 行的归并；结构化版是一次全表编辑。两者都不需要
新载体，也不需要封印。

**可证伪。** 如果团队的回答是「decisions.md 就是可变索引，档案才是权威，读者应该去读
archived design」，那就**不要加 gate**；把这句话写进表头，并删掉底部那节，避免两套记录
并存。关键是**选一种**，而不是继续让两种写法各自生长。

### 5.4 几个可选的廉价修补（不是必须）

| 修补 | 现状 | 为什么可以缓 |
|---|---|---|
| 归档卡的头部锁定 | 归档卡不 re-grade；若 `git mv` 手滑，`status: 待落地` 的卡可以躺在 `_archive/` 里不被发现 | 47 张有 frontmatter 的归档 issue 全是 `已结`，10 张 legacy 卡需要回退；今天无漂移。加一个「有 frontmatter 才查」的终态校验即可 |
| `_backlog` 顶层闭集 | DSH 对未知 lifecycle 目录直接报错；我们的 process gate 只查「该有的在不在」，不查「多出来的」 | 今天顶层是干净的；`plans/` 一类目录一旦出现，README 的「Not present by design」是散文。10 行 gate 即可 |
| 状态表双向同步 | capability 表有双向测试；`STATES` 只有代码权威，手册是散文 | DSH 的缺口一正是「闭集双份副本」。如果我们要补，照 capability 表的模式补，不要新造一种检查 |
| 缺口登记 | CHARTER 的 `Limit:` 只在部分 invariant 出现；多数节只有 owner / detector / anti-pattern | DSH 的 06 篇把「没有闭环」写成带可证伪观察的登记册。我们不必新开一页，但每个新 gate 应带一句「这不能证明什么」；这属于写作纪律，不是红灯 |
| 编辑期空白 | 没有任何工具在写的时候介入 | 这不是缺口，是形状检查只能在落盘后发生的必然；DSH 的时机表同样空着。写进文档即可，不要造一个编辑期 gate |

## 6. 建议顺序与立卡候选

**顺序：B → C → A。**

- **B 先做（已归档）**：成本最低、直接回答「孙目录」问题、不碰状态机；补上的是
  「不可见文件」这一类结构性风险。
- **C 次之**：账本每天都在长（135 行 / 23 天），越晚补，一次性归并越贵；而且它不改变任何
  工作流，只让「还作不作数」可查。
- **A 最后，但值得做**：它是概念上最大的一处缺口，却需要先定两件事——状态名
  （`不采纳` vs `已否`）和 review 级别（是否允许 `agent` 单独拒绝）。这两件是 owner 的决定，
  不该由研究替它选。定下来之后，它就是一个 ~10 文件的 process change。

**立卡候选**（B 已立卡；C/A 未建；研究不授权实现）：

| 候选 | 类型 | 一句话范围 | 验收 |
|---|---|---|---|
| `research-thread-depth` | Task | research 题目录的子目录闭集 + 索引反向检查 | 嵌套 `.md` 除了 `candidates/` 外变红；索引点到不存在的题变红 |
| `decision-ledger-supersession` | Task | `decisions.md` 选一种 supersession 形式并加 gate | 两套写法归并；successor 全部解析；表与节一致 |
| `issue-rejection-state` | Feature | 新增终态 `不采纳` 与 `> 不采纳：` 理由行 | 拒绝不需要 change；正文冻结；`review: user 或 skipped`；`openspec:new` 拒绝该状态 |

三张卡互不依赖，可以分别走 1 个 change；如果一起做，也仍然建议拆开，因为 B/C 是 tooling、
A 是 process contract，review 的边界不同。

B 已归档：[2026-11-14-research-thread-closed-depth](../../_archive/issues/2026-11-14-research-thread-closed-depth.md)
（2026-11-14）；C/A 等 B 走通后再决定。

## 7. 不该借的（附理由与测量）

### 7.1 哈希封印：不借，但把「语义冻结」说准

DSH 的归档是逐字节不可变的：三件套哈希、`manifest.json` 只增不改、唯一例外是具名哈希对
（`dsh:scripts/archived-agent-notes.ts:192`）。这对一个「只被阅读、不被引用修改」的决策语料
是合身的。

我们的归档层是**被持续修订**的：git 里 16 个提交在归档后改过 change 的 proposal/design/tasks，
24 个提交改过归档卡；改动包括补日期、脱敏 session id、修链接、补证据。这些是**合法的证据修正**，
不是翻案。字节封印会把它们全部变成具名例外，最后要么例外清单比规则长，要么大家学会
`--no-verify`——两种结果都比现状差。

我们真正需要防的是「归档被当成现行权威」，而这件事已经有
`tests/checks/archive-authority.test.mjs` 与 `status-audit` 的双向关系在管。**冻结的层次选对了：
语义冻结 > 字节冻结。** 如果将来要加硬约束，应该只封 `specs` 合并后的 delta（真正的契约），
而不是整只 change。

### 7.2 路径即状态：不借

DSH 用目录表达状态，所以「位置」与「状态」不可能不同步。我们的状态在 frontmatter，位置只表达
终态；`backlog:move` 是唯一写入者。把 issue 改成 `issues/推敲中/`、`issues/待落地/` 会让每次
状态迁移都变成一次 `git mv`，所有指向该卡的链接立刻断，且 frontmatter 仍然要保留 review 元数据
——等于两套状态。交付账本的状态是**工作流位置**，不是**语料生命周期**；轴序不同是对的。

### 7.3 第四层 / 决策 class 目录：不借

DSH 的 class 轴（feature/bug-fix/simplification/architecture/process/testing）是有用的，因为它
**改变规则**（architecture vs process 的边界、simplification 的「可观察行为是否改变」判据）。
我们的对应物已经存在：`capability`（13 个，行为归属）、`seam`（config/skill/protocol/state/gate/ui/distribution，
change 的技术缝）、`type`（Feature/Task/未定）。再加一层「决策种类」会与 capability 重复，
而且要为每一格维护闭集与校验——正是 DSH 用「放弃第四层」换来的那个取舍。

### 7.4 双语三件套：不借

DSH 的 `.md` / `.zh.md` / `.i18n.yaml` 是文档级双语契约，因为它的 note 是给两种语言的读者读的。
我们的双语契约在 UI copy（`tests/contracts/cockpit-client.spec.mjs` 的键对齐），不在文档层；
把两者混在一起会造出第二套「哪边是权威」的问题。

### 7.5 存在性门禁：不借

DSH 的规则要求「同一 PR 里加/更新 note」，但没有任何门禁检查「这个 PR 该不该带 note」，
因为「这次改动是不是非平凡」不可机械判定（`dsh:.agents/notes/README.md:46,48`）。我们的
`protected` change 用 `decision_id` 把
「有硬决策」的那一小片变成可解析的；其余靠模板里的 `docs + decision entry` 任务与 review。
这是正确的边界，不要为了「更严」去加一个猜意图的 gate。

### 7.6 「proposed → implemented 改写整篇」：不借

DSH 的 note 在落地时要整篇改写；我们的 change 把决策吸收进 design/spec，card 原地留在 intent
层。两种都成立，差别在「谁拥有落地后的事实」：DSH 是 note，我们是 spec。我们的做法多了一道
「card 不重写」的保护，少了一道「落地后语气必须现在时」的检查——但 spec 本身就是现在时，
所以不需要在 card 上重复。**缺的是拒绝边，不是改写边。**

### 7.7 动词命名 / 状态词禁令：不借为规则

源文件不强制（见 §1）。作为新 change id 的风格提示可以，但不要为它加 gate，更不要重命名
历史归档——那会直接违反「归档不改名」与「归档不是权威」两条已有的规矩。

## 8. 测量表（可复核）

口径：本仓工作树 2026-11-13（含未提交改动）；只数工作树文件；不去重「同一动作的两种视图」。

| 指标 | 值 | 怎么读 |
|---|---:|---|
| 归档 change 目录 | 176 | 其中 136 有 delta spec，40 是 process-only |
| 归档 issue（有 frontmatter） | 47 | 全部 `已结`；另有 10 张 legacy 卡无 frontmatter |
| 归档 bug（有 frontmatter） | 35 | 全部 `已修`；`不修` 0 张 |
| 活卡 | 1 issue + 16 bugs + 1 research 题 | 该 research 题就是本专题；此前 shelf 为空 |
| `docs/decisions.md` 行 | 135 | 6 行行内、14 条底部 bullet；13 个 successor D-id 全部解析 |
| 归档 research 题 | 51 | 8 张有 frontmatter（全 `已定性`），43 张 legacy |
| research 题目录下的嵌套目录 | 0 | 缺口是潜在的，不是现症 |
| 归档后被修改的 change 文档提交 | 16 | proposal/design/tasks 的 `--diff-filter=M` |
| 归档后被修改的卡片提交 | 24 | `_backlog/_archive/**/*.md` 的 `--diff-filter=M` |
| `docs/decisions.md` 历史删除的 D 行 | 63 | 含改链接/改措辞/重排；是「可改写」的上界，不是翻案数 |

复现命令（在本仓根执行）：

```sh
find openspec/changes/archive -mindepth 1 -maxdepth 1 -type d | wc -l
grep -h '^status:' _backlog/_archive/issues/*.md | sort | uniq -c
grep -h '^status:' _backlog/_archive/bugs/*.md | sort | uniq -c
grep -o '^| D[0-9]*' docs/decisions.md | tail -1
find _backlog/research _backlog/_archive/research -mindepth 2 -type d | wc -l
git log --format='%h' --diff-filter=M -- 'openspec/changes/archive/*/proposal.md' \
  'openspec/changes/archive/*/design.md' 'openspec/changes/archive/*/tasks.md' | wc -l
git log --format='%h' --diff-filter=M -- '_backlog/_archive/**/*.md' | wc -l
git log -p --format='%h' -- docs/decisions.md | grep -c '^-| D'
```

两个口径警告（与 DSH 的「同一批文件两个计数」同类）：

- **136 + 40 = 176 是目录口径**；`ls` 的 179 含 `STATUS.md` / `README.md` / `INDEX.md` 三个文件，
  不要混用。
- **47 + 10 = 57 是文件口径**；10 张 legacy 卡没有 frontmatter，任何「归档卡必须终态」的检查
  都要保留回退，否则会把历史判红。

## 9. 边界与未决

- 本文不评价 DSH 的 note 制度本身好不好；只评价哪些纪律可迁移。DSH 的语料规模、双语契约、
  下游引用成本都与我们不同，逐条对齐没有意义。
- **位置不动**：DSH 的 `notes/` 留在它原来的仓库位置；本文不提议搬动，也不提议在本仓新建
  `notes/`（D6 已否），也不把 issue 改成目录状态。借的是思想，不是位置。
- 计数只到本仓 `HEAD`；研究材料会过期，引用时请带日期。
- 未决：`不采纳` 还是 `已否`；拒绝是否允许 `review: agent`；`candidates/` 是否保留为唯一
  非材料子目录；`decisions.md` 选行内、底部还是 `Status` 列。这四个问题都是 owner 的决定，
  不是研究能替它定的。

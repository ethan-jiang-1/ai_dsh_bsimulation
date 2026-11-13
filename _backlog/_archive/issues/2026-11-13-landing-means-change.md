---
status: 已结
opened: 2026-11-13
type: Task
review: agent
reviewed: 2026-11-13
reviewer: agent
review_note: landing = system change + real-run evidence; the shape check refuses a record whose impact names no system path unless the round declares delivery: docs
---

# Issue: "落地"被当成状态名：只写卡/写研究/搬卡，也能自称落地

> 立卡：2026-11-13 ｜ 类型：Task ｜ 来源：同源项目 `ai_dsh_company` 的
> 《2026-11-13-landing-semantics-agents-md》（其 settled_issues 归档）
> ＋ 本仓原文核对。不是新功能，是"落地"这个词的定义。
>
> **结论/去向**：不重命名 `待落地`（另卡评估）；补一句**可复述的定义** + 一个能红的
> 检测器：change 归档时 `影响面` 必须点名 `_backlog/` 之外的系统路径。1 个 change。

## 问题与期望结果

**触发（同源项目用户原话）。**

> "见鬼了，就是你，就是走了个流程，你对系统改了啥嘛？啥都没改呀"
>
> "按照我们的流程，把这个落地吧——真正的落地……我们流程难道把落地都会理解错吗？"

那边两次"按流程落地"被执行成"写 RFC + 搬卡/归档"，`git show --stat` 只有
`_backlog`/`notes`，系统面零变更。根因不是执行懒，是**入口文档没有定义"落地"**。

**本仓的同一结构。** 核对原文：

- 根 `AGENTS.md` 只有一句 "delivery in code"，但工作流的门表把 `落地` 一行指向
  **状态** `待落地`；
- [_backlog/AGENTS.md](../AGENTS.md) 的五门表：`落地 | 待落地 | 已落修 | 产出卡`
  ——"落地"在这里等于"已经有载体"，不等于"系统变了"；
- [openspec/AGENTS.md](../../openspec/AGENTS.md)：`applied` 的定义是 "tasks checked;
  code/tests/**docs** and the Delivery Record filled"——一个只改 `_backlog/` 与自己
  `openspec/changes/<id>/` 的 change 同样满足；
- [60-dev-loop.md](../../docs/guides/60-dev-loop.md) 有一句最接近的定义
  （"A delivery is one vertical slice: code/config + test + docs"），但它只在"你要改
  代码"时才被读到，且没有检测器。

**我们已经有的拦截不够。** 2026-11-13 落地的
[closeout-evidence-gate](../../openspec/changes/archive/2026-11-13-closeout-evidence-gate/proposal.md)
拦的是"**没跑**"；没有任何东西拦"**没改系统**"。

**期望结果（fresh agent 只读根 `AGENTS.md` 就能复述）。**

1. **落地 = 系统里出现可验证的变更**（代码 / 门禁 / 模板 / 技能 / 探针 / 契约文档）
   **+ 实跑证据**；写卡、写研究、搬卡、归档都不算。
2. **走流程 = 保证落地正确的**手段，不是落地的替代品；只产出文档的轮次必须自称
   "立项 / 交接"。
3. `待落地` 是"已定性、等载体"，**不是**"已落地"。

## 当前情况

- 本仓今日的对照证据：`4e30a3a`（research + issue）只动 `_backlog/`，`git show
  --stat` 与同源项目的两个错误示范同形；它不是 change，所以这次没错。**但没有检测器
  区分"一个 issue 提交"和"一个已归档的 change"**——后者可以同样只动 `_backlog/` 而
  被称作落地。
- 三个今天归档的 change 反倒是对的：`影响面` 点名了 `checks/`、`tests/`、`probes/`、
  `docs/`、workflow——它们真的改了系统。
- 同源项目输掉的方案值得直接借用：只改措辞、不加门禁，下一轮仍会把写 RFC 当落地。

## 未决问题

- **要不要重命名 `待落地` → `待实施`？** 同源项目也把这条留作另卡（100+ 卡/门禁/
  模板迁移）。本卡默认**不重命名**：歧义出在"落地"这个词被当成行为，补定义 + 检测器
  即可。
- **"系统"的路径集合**：建议 `packages/`、`checks/`、`tests/`、`probes/`、`docs/`、
  `dev/`、`.github/`、`openspec/specs/`、根配置文件；不算系统的：`_backlog/`、
  `openspec/changes/<本 change>/`、`runtime/`。这条需要一次确认。
- **纯 docs 的 change 算不算落地？** 算——文档是契约的一部分（`docs/` 在系统集合
  里）；不算的只有"只动台账"。

## 下一步

```sh
pnpm openspec:new landing-semantics --issue 2026-11-13-landing-means-change --no-spec
```

三步：定义进根 `AGENTS.md` + `_backlog/AGENTS.md` + `60-dev-loop`；门禁加"`影响面`
必须点名系统路径，否则需要 `delivery: docs` 理由"；负例照样先红。

## 方案与取舍

**S1（采用）· 一句定义 + 一个机械检测器。**

- 定义写进入口（根 `AGENTS.md` 的半句、`_backlog/AGENTS.md` 的门表注、`60-dev-loop`
  的第一节），因为 fresh agent 只读根。
- 检测器只做一件机械事：**归档时，`Delivery Record.影响面` 必须至少点名一个
  `_backlog/` 与自己 change 目录之外的路径**；若整轮确实只是台账，必须写
  `delivery: docs` 并给理由，归档门不拦但记录在案。

**S0 · 只改措辞。** 否决：同源项目已经证明下一轮照样发生。

**S2 · 重命名 `待落地`。** 暂缓：迁移面大，且歧义不是状态名本身，是"落地"被当成行为。

**S3 · 检测"只改 `_backlog` 的提交"。** 否决：误伤合法的卡整理、研究提交（比如本次
`4e30a3a`）；改为在 change 的 `影响面` 上自证。

**S4 · 给卡加 `## 落地证据` 节。** 部分借用：本仓的载体是 change 的 Delivery
Record，已经有证据区；再加一节会让同一事实写两遍。只借用它的**入口定义**。

**关键取舍：** 定义要能在 30 秒内复述，检测器要一眼能判；不引入第二个台账。

## 验收标准

1. 根 `AGENTS.md` 有一段能直接复述的定义：落地 = 可验证的系统变更 + 实跑证据；
   写卡/写研究/搬卡/归档不算；`待落地` 是等载体，不是已落地。
2. `_backlog/AGENTS.md` 的五门表旁注明同一定义；`60-dev-loop.md` 第一节有"用户说
   落地 = 实施到系统面；只写 RFC/搬卡不算"。
3. 归档门：`影响面` 不含任何系统路径、且没有 `delivery: docs` 理由 → FAIL，并点名
   "this change touched no system path"。
4. 负例先红：构造一个只点名 `_backlog/` 的 change，`pnpm openspec:archive` 必须拒；
   加上 `delivery: docs (wording only)` 后放行。
5. `pnpm test` / `verify:fast` / `openspec:check` 绿。

## Change map

- change_count: 1
- changes: `landing-semantics`
- why_this_many: 一处改动，两类载体：入口定义（三份文档）与归档门的 `影响面` 判据。
  同一个 owner（归档门）与同一次 review。
- not_split_because: 定义与检测器必须同批落地；只落定义就是 S0，只落检测器会让人
  不知道它为什么红。
- landing_order: `landing-semantics`

## 落地关联

- change: `landing-semantics` (archived 2026-11-13)

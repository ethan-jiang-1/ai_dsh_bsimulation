# Issue: 管理者 UX — 从工程控制台到决策台

> 统一产品旅程研究：[`2026-10-29-bizsim-product-journey`](../../research/2026-10-29-bizsim-product-journey/README.md)。本卡保留已落地 changes 与未完成真人验收的历史记录；后续 manager surfaces 以统一研究为准。

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Feature

> 关账（2026-10-30）：三个 change 均已归档。剩余三项后置人工验收——完整 H0–H2 三张决策卡、
> 1280/390 暗色 live render、三人走查——按卡头声明承接给
> [`2026-10-29-bizsim-product-journey`](../../issues/2026-10-29-bizsim-product-journey.md) 的 L4 delivery face
> （research `2026-10-29-bizsim-product-journey` §11.2）。本卡不宣称这三项已经通过。

## 问题与期望结果

管理者打开 BizSim 时，面对的是一套工程师视角的界面：英文壳、工具调用、token/速度、`check:* FAIL (13)`、162 行英文 FINAL。他能看到很多数据，但回答不了三个问题：

- 现在走到哪、需要我做什么；
- 结论是什么、凭什么；
- 什么情况下这个结论会变、谁负责复查。

期望：一个**决策台**，不是管理后台。默认一屏给出判断、依据、风险、缺口与待决；过程可核但不打扰；交付物是能带到会上的一页纸。原方案以 H0/H1/H2 描述三类业务决策 checkpoint；这不应被解读为所有人工交互最多三次。实际 ask-card count、H1/H2 合并规则与 Basis/research authorization 现由统一产品旅程研究复核。

完整方案与证据见 [research/2026-10-28-executive-ux.md](../_archive/research/2026-10-28-executive-ux/2026-10-28-executive-ux.md)。

## 当前情况

- 语言三套并存：壳英文（当前开发环境）、产品文案中文、模型评审与 FINAL brief 英文。
- 过程页把 `check:basis FAIL (13)` 与"完成"并排展示（`runs/case-haitai-ai-cost/logs/checks.md`：25 行校验记录中 14 行 FAIL，多为格式修正后重跑）。
- Brief 侧栏缺反方、缺口、独立验证；Decision 视图仍是审计语言。
- `process.mjs` 已有 `aggregateGates`（attempts/fails/last），数据够，渲染方式错。
- `DECISION.json` 已覆盖 call/crux/change/against/gaps/ask/provenance；缺的是管理者渲染与语言，不是数据模型。

## 未决问题（记录假设，不阻塞）

1. 管理者是否本人操作 DSH：**假设是**（现有产品形态）；导出是补充，不是唯一入口。
2. "管理者模式"默认开还是可选：**假设默认开**，一期不做开关。
3. 先做哪些：**先 C1+C2 的最小切片（P0–P2）**，C3 随后。

## 下一步

1. `executive-language`：输出语言规则 + 阶段简报 + 决策卡文案（P0/P1）。
2. `executive-cockpit`：过程叙事 + 决策卡可靠性/反方/缺口 + 工作台（P2–P4）。
3. `decision-pack`：一页纸导出（P5）。
4. 每个 change 完成后跑 `pnpm verify`、`pnpm test`、`pnpm openspec:check`，用真实案例走查。

## 方案与取舍

- **决策台而非管理后台**：默认一屏判断；过程第二层；审计第三层。取舍：不追求"用完所有屏幕"，宁可折叠。
- **可靠性不用分数**：证据覆盖 + 独立评审 + 独立验证 + 时效/指纹。取舍：不做加权可信度。
- **对话是入口与业务决策面**：阶段简报固定 5 行；业务 decision card 一次一问。H0/H1/H2 是业务 checkpoint 类别，不承诺授权/research/异常恢复等其他人工互动也受“三次”上限；checkpoint 与实际 Ask-card 数/ledger rows 的映射仍由统一研究和规范 reconciliation 定义。取舍：不在对话里展开完整证据。
- **不遮蔽宿主 UI**：不替换 `ask_user_question`/`present` 工具卡，不 fork 壳。取舍：token/速度/Trajectory 无法产品层隐藏，记为上游缺口。
- **不新增状态权威**：案件页只读；回答经 `bsim decide` 落账；不复制 session log。

## 验收标准

- 一次真实 run 的面向管理者文字为中文；标识符保持英文。
- 固定 5 行阶段简报；H0/H1/H2 的实际 Ask-card 数和每张 answer 到 ledger rows 的映射须与最终 run-type/route policy 一致。历史合并 H1/H2 说法与 normative one-card-per-checkpoint 需在统一产品旅程 review 中解决；本条不承诺全流程最多三次人工 Ask。
- 过程页主视图不出现 `check:`/`PASS`/`FAIL`；异常时置顶并给下一步。
- Brief 一屏含：推荐、置信、3 条关键点、反方摘要、≤3 个缺口、可靠性一行、你的决定。
- 原定 3 人走查 5 项中至少 4 项一次通过；为历史验收目标，当前仍未完成。统一产品旅程 issue 将重新核对样本数、任务场景与验收脚本，不把该目标写成已通过事实。
- 一页纸 A4 一页；离开系统可独立读懂结论、风险、缺口、复查。

## Change map

- change_count: 3
- changes: executive-language, executive-cockpit, decision-pack
- why_this_many: 三个独立能力契约——`run-protocol`（面向人的输出与 HITL 对话协议）、`cockpit`（投影与渲染）、`decision-brief`（一页纸产物）；各自有 delta spec、验收与独立落地顺序。
- not_split_because: 三者共享同一问题定义与同一组走查标准，不按文件、任务或并行度拆分；N=3 是能力边界的结果，不是变更工厂。
- landing_order: executive-language -> executive-cockpit -> decision-pack

## 落地关联

- change: `decision-pack` (archived 2026-10-28)
- change: `executive-language` (archived 2026-10-28)
- change: `executive-cockpit` (archived 2026-10-28)

## 后置人工验收

以下三项无法由 keyless 测试或单 turn 证明，需真人执行后才能把此卡置为"已结"：

- [ ] 完整 H0–H2 run：三张决策卡各一张、推荐置首、每项有后果（单 turn 已证明 5 行格式，不证明三张卡）。
- [ ] 过程页 live render：1280/390、暗色；主视图无 `check:`/`PASS`/`FAIL`。
- [ ] 三人走查：30 秒说出结论/风险/下一步；3 分钟找到 3 条证据与 2 个缺口；5 项至少 4 项一次通过。

已记录的证据见 [_backlog/_archive/research/2026-10-28-executive-ux-live](../_archive/research/2026-10-28-executive-ux-live/observation.md)（单 turn、页面加载、真实案例一页纸）。

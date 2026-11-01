# Plugin as product：插件是产品，workspace 是它工作的用户项目

> 问题：上一轮把 run bundle 移进 `<workspace>/runs/` 之后，为什么产品能力仍只覆盖 run、启动时页面拿不到 workspace、README/手册与 spec 仍各说一套？本轮要定清 plugin product / profile / workspace / run bundle 的身份、启动解析、会话身份、数据归属与安装面，并给出可落地的修正计划。
> 消费者：[2026-11-01-plugin-as-product](../../_archive/issues/2026-11-01-plugin-as-product.md)；上游产品定义 [2026-10-29-bizsim-product-journey](../../issues/2026-10-29-bizsim-product-journey.md)。
> 产出的卡：[2026-11-01-plugin-as-product](../../_archive/issues/2026-11-01-plugin-as-product.md)（program card，`已结`）。
> 归档：—（未归档）

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [retrospective.md](retrospective.md) | 反省：上一轮为什么做歪；八个根因、三个 inversion、防止规则 | 2026-11-01 |
| [plugin-product-model.md](plugin-product-model.md) | 主分析：身份、三个面、四个空间、启动解析、会话绑定、安装/首启生命周期、内容与产物的边界 | 2026-11-01 |
| [gap-audit.md](gap-audit.md) | 上一轮“数据搬了、会话没搬”的逐文件证据：P0/P1/P2、测试与门禁为什么没抓住 | 2026-11-01 |
| [landing-plan.md](landing-plan.md) | 执行顺序：P0 探针 → 3 个 change 的顺序、门、验收、发布点与止损 | 2026-11-01 |
| [review-plan.md](review-plan.md) | 给 review 的详细计划：硬边界、七条探针、change 任务/测试/demo、证据门、时间、48 小时 | 2026-11-01 |
| [decision-register.md](decision-register.md) | 待拍板 DR-1..DR-13：会话身份、首页形态、首启、安装面、改名、旧根退役 | 2026-11-01 |

## 与上一轮研究的关系

[2026-11-01-workspace-as-product](../2026-11-01-workspace-as-product/README.md) 的**数据面结论继续有效**：
run bundle 落在 `<workspace>/runs/case-<slug>/`，`setup.json` schema 2 加可选 `workspace`，
`bsim adopt` 只读旧根。**被修正的是框架与落点完整性**：它把这一轮命名为
“workspace as product”，把 workspace 当成产品边界；实际产品是**插件 + 它自己的启动 profile**，
workspace 只是产品工作的用户项目。命名错位不要紧，要紧的是实现里**会话仍开在 run 上**、
**启动链没有把 workspace 交给页面**、**spec/README/手册仍有两套模型**。本轮的
[gap-audit](gap-audit.md) 给出证据；[landing-plan](landing-plan.md) 给出修正顺序。

## 一句话

**产品是插件（pack + 专用 profile），workspace 是用户的项目，`<workspace>/runs/case-<slug>/`
是一次评审的产物；启动时产品解析 workspace（或询问），会话的 `header.cwd` 是 workspace，
有效工作目录才是 run。**

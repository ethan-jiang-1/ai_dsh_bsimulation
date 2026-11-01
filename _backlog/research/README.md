# research — 研究题与活跃材料

研究按**研究题**组织：一个研究题 = 一个目录 + 一张题名页（`README.md`）。题名页是这轮的
**名头**：回答「研究什么、服务谁、长出了哪些卡、有哪些材料」。材料住在题目录内；研究收结、
最后一个消费者离开后，整个目录原样迁入 [`_archive/research/`](../_archive/research/README.md)。

非权威。研究只解释、质疑或准备 issue；它不授权实现。当前行为住 `openspec/specs/`，决定住
change 的 `design.md` 或 `docs/decisions.md`。总流程见 [_backlog 入口](../README.md)。

## 一个研究题长什么样

```text
research/
  README.md                          ← 本页：活跃题名索引（shelf 根不放材料）
  YYYY-MM-DD-<slug>/                 ← 研究题（目录名 = 首份材料日期 + slug）
    README.md                        ← 题名页（不是研究正文）
    <slug>.md                        ← 活文档：会反复修订的分析
    YYYY-MM-DD-<slug>.md             ← 时点记录：一次观察、一轮快照
    diagrams/  ux/                   ← 资产组：≥2 个文件同组时才建子目录
```

题名页模板（`> 归档：` 活跃时写 `—`，归档后填日期）：

```markdown
# <名头>：<一句话>

> 问题：这轮研究要回答什么
> 消费者：<发起 / 使用它的 issue、bug 或 change；写链接>
> 产出的卡：<研究结论落地后新立的卡；没有写 —>
> 归档：—（未归档）

## 材料
| 文件 | 作用 | 日期 |
```

## 约定

- **单位是题，不是材料类型。** shelf 不再有 `evidence/`、`reviews/`、`programs/` 这类按文件
  类型分的子目录——按类型分回答不了「谁还在用这份材料」，归档时只能猜。归档区同样是题名目录，
  见[归档索引](../_archive/research/README.md)。
- **slug**：小写 kebab-case；目录名 = 首份材料日期 + slug，与本仓 issue / bug 卡片同一习惯；
  归档不改名。
- **材料两种**：`<slug>.md` 是活文档（`scenarios.md` 这种会一直改，名里带日期反而撒谎）；
  `YYYY-MM-DD-<slug>.md` 是时点记录，日期 = 首写日。材料一律平铺在题目录下，材料表才能一行一份。
- **frontmatter**：材料的首字段 `topic`、第二字段 `intent`，**不写 `status`**——题的状态由它在
  活跃区还是归档区表达，`> 归档：` 行是唯一的生命周期记号。
- **资产子目录**按内容命名（`diagrams/`、`ux/`），只在 ≥2 个文件同组时才建；单文件直接拍平。
  二进制资产按仓库 hygiene 规则不入库，题名页按组点名即可。
- **消费者与产出的卡**：消费者 = 谁委托 / 使用这轮研究；产出的卡 = 研究结束后由它长出来的
  issue / bug 卡。两者都写相对链接，没有就写 —。卡正文里再链回题名页，形成双向可回溯。
- **材料表必须逐份点名 `.md`**；题名页与盘上不一致就是名头没交代清楚。
- **收什么 / 不收什么**：收服务活跃卡、值得保留的调研材料，半成品合法；不收抛弃型草稿（留在
  树外），也不收价值越过所有卡的留存型参考（那归 [00-index](../../docs/00-index.md)）。
- **归档**：`git mv` 整个题名目录到 `_archive/research/<slug>/`，slug 不变；题名页补
  `> 归档：YYYY-MM-DD`，归档索引只加一行。正文不重写，只修搬迁所需的相对链接。归档后仍可被
  活跃卡引用；引用不等于让研究「复活」。

## 索引

| 名头 | 问题 | 消费者 | 材料 |
|---|---|---|---|
| [2026-11-01-plugin-lifecycle-conformance/](2026-11-01-plugin-lifecycle-conformance/README.md) · 插件生命周期一致性：从"能装进 profile"到"能被社区市场正确安装" | 包形已是 bundle、`dsh plugin add` 也跑得通，为什么 `_dist/` 仍与宿主的分发/安装/初始化/卸载约定差一截；差距与修的顺序 | [plugin-lifecycle-release](../issues/2026-11-01-plugin-lifecycle-release.md) | 3 份 |
| [2026-11-01-plugin-as-product/](2026-11-01-plugin-as-product/README.md) · Plugin as product：插件是产品，workspace 是用户项目 | 上一轮“数据搬了、会话没搬”的修正：插件/profile/workspace/run bundle 的身份、启动解析、会话身份、证据门、安装面与全仓术语 | [plugin-as-product](../_archive/issues/2026-11-01-plugin-as-product.md)、[product-journey](../issues/2026-10-29-bizsim-product-journey.md) | 6 份 |
| [2026-11-01-workspace-as-product/](2026-11-01-workspace-as-product/README.md) · Workspace 即产品边界 | 独立 profile 启动后，产物如何落在用户的 workspace 内；目录、解析、绑定、归属与迁移 | [workspace-placement](../_archive/issues/2026-11-01-workspace-placement.md)、[workspace-session](../_archive/issues/2026-11-01-workspace-session.md)、[workspace-launch](../_archive/issues/2026-11-01-workspace-launch.md) | 8 份 |
| [2026-10-29-bizsim-product-journey/](2026-10-29-bizsim-product-journey/README.md) · BizSim 产品定义、输入准入与决策旅程 | 核心用户任务、输入准入、从新建到 FINAL 的旅程 | [product-journey](../issues/2026-10-29-bizsim-product-journey.md)、[executive-ux](../_archive/issues/2026-10-28-executive-ux.md)、[new-simulation-entry](../_archive/issues/2026-10-29-new-simulation-entry.md) | 9 份 + `*.svg` |

归档题名见 [_archive/research/README.md](../_archive/research/README.md)；本页只列活跃题名，不重复逐文件清单。

## 维护

- 新研究先建题名目录与题名页，再写材料；不要先在 shelf 根落文件。
- 题名页的「消费者 / 产出的卡」随卡的生命周期更新；卡片归档时，若研究已无活跃消费者，整目录迁走。
- 本页一题一行；归档索引一题一行。逐文件清单不在两个索引里重复。
- `pnpm backlog:status` 的 `Research threads` 段按目录列题与 `candidates/`；`candidates/` 与二进制
  资产不算材料（资产常是本地产物，fresh clone 里可能不存在）。
- 形状由 `pnpm openspec:check` 校验，规则体在
  [`checks/gates/research.mjs`](../../checks/gates/research.mjs)：活跃区与归档区同一套规则——shelf 根
  只放 `README.md`、每题有题名页与三行头、索引点名每个题目录、题名页逐份点名根级 `.md` 材料。
  门禁只证形状，不证证据质量。

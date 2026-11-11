# research — 研究题与活跃材料

研究按**研究题**组织：一个研究题 = 一个目录 + 一张题名页（`README.md`）。题名页是这轮的
**名头**：回答「研究什么、服务谁、长出了哪些卡、结论是什么、有哪些材料」。材料住在题目录内；
研究收结、最后一个消费者离开后，整个目录原样迁入 [`_archive/research/`](../_archive/research/README.md)。

非权威。研究只解释、质疑或准备 issue；它不授权实现。当前行为住 `openspec/specs/`，决定住
change 的 `design.md` 或 `docs/decisions.md`。状态机见 [_backlog/AGENTS.md](../AGENTS.md)；
下游生命周期见 [openspec/AGENTS.md](../../openspec/AGENTS.md)。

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

题名页模板（新建用 `pnpm backlog:new research --slug <slug> --question "..."`）：

```markdown
---
status: 调研中
opened: YYYY-MM-DD
---

# <名头>：<一句话>

> 问题：这轮研究要回答什么
> 消费者：<发起 / 使用它的 issue、bug 或 change；写链接>
> 产出的卡：<研究结论落地后新立的卡；没有写 —>
> 结论：—（已定性时填一句话结论）
> 归档：—（归档后填日期）

## 材料
| 文件 | 作用 | 日期 |
```

材料首部：

```yaml
---
topic: <thread slug>
intent: <这份材料回答什么 / 为什么存在>
---
```

**材料不写 `status`。** 题的状态在题名页 frontmatter；材料是证据，不是第二个状态源。

## 约定

- **单位是题，不是材料类型。** shelf 不再按 `evidence/`、`reviews/`、`programs/` 分；归档时
  按题整体迁移。归档区同样是题名目录，见[归档索引](../_archive/research/README.md)。
- **slug**：小写 kebab-case；目录名 = 首份材料日期 + slug，与本仓 issue/bug 卡片同一习惯；
  归档不改名。
- **材料两种**：`<slug>.md` 是活文档；`YYYY-MM-DD-<slug>.md` 是时点记录，日期 = 首写日。
  材料一律平铺在题目录下，材料表才能一行一份。
- **状态**：`调研中 → 已定性`。`已定性` 要求 `> 结论：` 有真内容、`> 产出的卡：` 已点名
  （没有写 —）、review 已记录；没有活跃消费者时整目录归档。不设 `已归档`，位置 + `> 归档：`
  就是归档状态。
- **review**：`review: agent|user|skipped` + `reviewed` + `reviewer` + `review_note`，
  与卡片同一套字段；研究结论的语义审查按风险，`skipped` 必须写理由。产出的卡承载各自的
  实施复核。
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
| [2026-11-11-dsh-orchestration-native-fit/](2026-11-11-dsh-orchestration-native-fit/README.md) | DSH 的委派/编排原语各自保证什么；BizSim 把 run 编排放在了哪条通道、哪层合同；哪些是 DSH 的能力缺口、哪些是本仓的设计缺口，先改哪个？ | [仓库 owner](../../AGENTS.md)（本轮直接请求） | 5 份 |
| [2026-11-03-fresh-agent-cleanup-r3/](2026-11-03-fresh-agent-cleanup-r3/README.md) | 本轮（第三轮）七维的真实分是多少、腐化落到了哪一层、哪些是孤立/老旧可安全清理的？ | [仓库 owner](../../AGENTS.md)（本轮直接请求） | 1 份 |

此前各题（产品旅程、workspace 边界、plugin-as-product、插件生命周期、第七维第一/二轮大扫除）
的消费者都已落地或转卡，题目录整体迁入归档区。归档题名见
[_archive/research/README.md](../_archive/research/README.md)；本页只列活跃题名，不重复逐文件清单。

## 维护

- 新研究先建题名目录与题名页（`backlog:new research`），再写材料；不要先在 shelf 根落文件。
- 题名页的「消费者 / 产出的卡 / 结论」随卡的生命周期更新；卡片归档时，若研究已无活跃消费者，
  整目录迁走。
- 本页一题一行；归档索引一题一行。逐文件清单不在两个索引里重复。
- `pnpm backlog:status` 的 `Research threads` 段按目录列题、状态与 `candidates/`；`candidates/`
  与二进制资产不算材料。
- 形状由 `pnpm openspec:check` 校验，规则体在
  [`checks/gates/research.mjs`](../../checks/gates/research.mjs)：活跃区要求 frontmatter
  `status/opened`、五条 banner、`已定性` 的结论、材料 `topic/intent`；归档区对旧格式保留
  三行头回退。门禁只证形状，不证证据质量。

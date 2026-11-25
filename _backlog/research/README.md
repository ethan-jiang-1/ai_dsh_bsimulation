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
    candidates/                      ← 草稿：不是材料，不写 frontmatter
    diagrams/  ux/                   ← 资产组：闭集，≥2 个非隐藏文件，不放 .md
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
- **子目录闭集**：题目录下只允许 `candidates/`（草稿，不是材料，不查 frontmatter）、
  `diagrams/`、`ux/`（资产组，≥2 个非隐藏文件，不放 `.md`）。其他目录、资产组里的 `.md`、
  资产组再嵌套目录都是错误；新增一个组要同时改 `checks/gates/research.mjs` 与本页。
  单文件资产组拍平到题目录；二进制资产按仓库 hygiene 规则不入库，题名页按组点名即可。
- **消费者与产出的卡**：消费者 = 谁委托 / 使用这轮研究；产出的卡 = 研究结束后由它长出来的
  issue / bug 卡。两者都写相对链接，没有就写 —。卡正文里再链回题名页，形成双向可回溯。
- **材料表必须逐份点名根层 `.md`**；`candidates/` 草稿不算材料；题名页与盘上不一致就是
  名头没交代清楚。
- **收什么 / 不收什么**：收服务活跃卡、值得保留的调研材料，半成品合法；不收抛弃型草稿（留在
  树外或 `candidates/`，不进材料表），也不收价值越过所有卡的留存型参考（那归
  [00-index](../../docs/00-index.md)）。
- **归档**：`git mv` 整个题名目录到 `_archive/research/<slug>/`，slug 不变；题名页补
  `> 归档：YYYY-MM-DD`，归档索引只加一行。正文不重写，只修搬迁所需的相对链接。归档后仍可被
  活跃卡引用；引用不等于让研究「复活」。

## 索引

| 名头 | 问题 | 消费者 | 材料 |
|---|---|---|---|
| [2026-11-25-dsh-sandbox-escalation/](2026-11-25-dsh-sandbox-escalation/README.md) | 为什么一个纯读命令会被要求 danger-full-access，以及怎样把工作搬回可控工作区以避免这类审批 | 本机 BizSim H0 operator run（非入库） | [解剖](2026-11-25-dsh-sandbox-escalation/sandbox-escalation.md)、[零提权手册](2026-11-25-dsh-sandbox-escalation/zero-escalation-playbook.md)、[时间线](2026-11-25-dsh-sandbox-escalation/2026-11-25-approval-timeline.md) |
| [2026-11-23-preventive-coding-and-detection/](2026-11-23-preventive-coding-and-detection/README.md) | 在 2026-11-21-preventive-single-owners 落地后仍连续暴露 42 个缺陷（BUG-184..225）的背景下：1) 代码实践上还能做什么从根本上提早预防 bug；2) 除了端到端测试之外，还有哪些更高效、可自动化的找 bug 手段？ | 2026-11-23-domain-linter-and-chaos-matrix、2026-11-23-result-types-strict-null-and-reachability | [尸检与现状](2026-11-23-preventive-coding-and-detection/2026-11-23-post-single-owner-autopsy.md)、[预防编程实践](2026-11-23-preventive-coding-and-detection/coding-practices-prevention.md)、[非 E2E 找 Bug](2026-11-23-preventive-coding-and-detection/bug-finding-methods-beyond-e2e.md)、[领域 Linter](2026-11-23-preventive-coding-and-detection/custom-domain-linter.md)、[ROI 与路线](2026-11-23-preventive-coding-and-detection/roadmap-and-roi-matrix.md) |
| [2026-11-21-e2e-quality/](2026-11-21-e2e-quality/README.md) | 在预防性单一拥有者改造之后，端到端用户旅程能否比探索测试更有效地暴露近期改动引入的回归？ | 2026-11-21-preventive-single-owners（已归档） | [设计](2026-11-21-e2e-quality/2026-11-21-e2e-matrix.md)、[第一轮](2026-11-21-e2e-quality/2026-11-21-e2e-run.md)、[第二轮](2026-11-21-e2e-quality/2026-11-22-e2e-round2.md)、[第三轮](2026-11-21-e2e-quality/2026-11-23-e2e-round3.md) |

此前各题（产品旅程、workspace 边界、plugin-as-product、插件生命周期、第七维第一/二/三轮大扫除、
DSH 编排原生契合、测试策略对照、为什么 bug 会漏出、notes 纪律对照、治理棘轮、源码/测试树分组词汇）
的消费者都已落地或转卡，题目录整体迁入归档区。三个题名（治理棘轮、源码/测试树分组词汇、测试树 carrier 对应）
已于 2026-11-16 整目录迁入归档区：其中 `2026-11-15-test-tree-carrier-mirror` 的消费者
[2026-11-15-test-tree-carrier-migration](../_archive/issues/2026-11-15-test-tree-carrier-migration.md)
因阶段 0–2 从未开始、前提已被后续改造作废，经用户决定强制归档。引用归档材料不使研究「复活」。
本页目前没有活跃题。归档题名见
[_archive/research/README.md](../_archive/research/README.md)；本页只列活跃题名，不重复逐文件清单。

## 维护

- 新研究先建题名目录与题名页（`backlog:new research`），再写材料；不要先在 shelf 根落文件。
- 题名页的「消费者 / 产出的卡 / 结论」随卡的生命周期更新；卡片归档时，若研究已无活跃消费者，
  整目录迁走。
- 本页一题一行；归档索引一题一行。逐文件清单不在两个索引里重复。
- **索引与目录双向**：盘上有、索引没提，或索引提了、盘上没有，都是错误；新增/删除题时在
  同一次改动里改索引。
- `pnpm backlog:status` 的 `Research threads` 段按目录列题、状态与 `candidates/`；`candidates/`
  与二进制资产不算材料。
- 形状由 `pnpm openspec:check` 校验，规则体在
  [`checks/gates/research.mjs`](../../checks/gates/research.mjs)：活跃区要求 frontmatter
  `status/opened`、五条 banner、`已定性` 的结论、材料 `topic/intent`；两个 shelf 都查
  索引↔目录双向、题目录子目录闭集（`candidates/` / `diagrams/` / `ux/`）与资产组 ≥2 文件；
  归档区对旧格式保留三行头回退。门禁只证形状，不证证据质量。

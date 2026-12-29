# research — 研究题与活跃材料

研究按**研究题**组织：一个研究题 = 一个目录 + 一张题名页（`README.md`）。题名页是这轮的
**名头**：回答「研究什么、服务谁、长出了哪些卡、结论是什么、有哪些材料」。材料住在题目录内；
研究收结、最后一个消费者离开后，整个目录原样迁入 [`_archive/research/`](../_archive/research/README.md)。

非权威。研究只解释、质疑或准备 issue；它不授权实现。当前行为住 `openspec/specs/`，拒绝路线住
`openspec/rejected/`，单变更取舍住 `design.md`。状态机见 [_backlog/AGENTS.md](../AGENTS.md)；
下游生命周期见 [openspec/AGENTS.md](../../openspec/AGENTS.md)。

**研究先行**：需要预研、调研或实验的问题先开题；结论未定时不要立 issue 或 change。结论
清楚后，把要做的事显式立成 issue 并双向链接；研究本身不授权实现。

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
  资产组再嵌套目录都是错误；新增一个组要同时改 `checks/gates/research.ts` 与本页。
  单文件资产组拍平到题目录；二进制资产按仓库 hygiene 规则不入库，题名页按组点名即可。
- **消费者与产出的卡**：消费者 = 谁委托 / 使用这轮研究；产出的卡 = 研究结束后由它长出来的
  issue / bug 卡。两者都写相对链接，没有就写 —。卡正文里再链回题名页，形成双向可回溯。
- **材料表必须逐份点名根层 `.md`**；`candidates/` 草稿不算材料；题名页与盘上不一致就是
  名头没交代清楚。
- **收什么 / 不收什么**：收服务活跃卡、值得保留的调研材料，半成品合法；不收抛弃型草稿（留在
  树外或 `candidates/`，不进材料表），也不收价值越过所有卡的留存型参考（那归
  [docs/README](../../docs/README.md)）。
- **归档**：`git mv` 整个题名目录到 `_archive/research/<slug>/`，slug 不变；题名页补
  `> 归档：YYYY-MM-DD`，归档索引只加一行。正文不重写，只修搬迁所需的相对链接。归档后仍可被
  活跃卡引用；引用不等于让研究「复活」。最后一个活跃消费者归档时，这个题在同一 closeout /
  sweep 里迁走，不等用户提醒。机械步骤交给 `pnpm research:archive <slug>`（`git mv` + banner +
  双索引 + 相对链接；`--dry-run` 预览，可重复执行）；它把新行放到归档索引的「新归档」表，不判断
  研究是否该归档，也不代替归类。

## 索引

| 名头 | 问题 | 消费者 | 材料 |
|---|---|---|---|
| [2026-12-29-what-and-eval-round4-shadow-parser/](2026-12-29-what-and-eval-round4-shadow-parser/README.md) | 前三轮修好评测与公开 seam 之后，为什么 handwritten-yaml-rewrite 在第三轮以 input-space-matrix 升格后仍在 2026-12-25 同一天复发 6 张 bug？第 4 层根因是不是：升格只增大输入矩阵、却保留了一个影子 YAML 规范；把 checks/gates/pack.ts 的手写 YAML 扫描器换成宿主同款 yaml 解析器（single owner），能否让这类缺陷不再可能？ | 用户委托（2026-12-29，第四轮剥洋葱） | [活文档](2026-12-29-what-and-eval-round4-shadow-parser/what-and-eval-round4-shadow-parser.md)、[证据](2026-12-29-what-and-eval-round4-shadow-parser/2026-12-29-shadow-parser-evidence.md) |
| [2026-12-29-what-and-eval-round4-bug-engine-remediation/](2026-12-29-what-and-eval-round4-bug-engine-remediation/README.md) | 在前三轮之后，1,195 个历史 Bug 暴露出的硬功夫、流程、下笔改码思路与智能体质量思路的深层结构性生成器是什么？如何中肯取舍既有二轮评估交接建议，并制定可证伪、不重复前三轮的根本改观蓝图？ | 用户委托（2026-12-29，第四轮剥洋葱与根本改观规划） | [活文档](2026-12-29-what-and-eval-round4-bug-engine-remediation/what-and-eval-round4-bug-engine-remediation.md)、[证据](2026-12-29-what-and-eval-round4-bug-engine-remediation/2026-12-29-bug-engine-forensics.md) |

归档题名见 [_archive/research/README.md](../_archive/research/README.md)。

此前已结题归档的所有研究题（涵盖产品旅程、workspace 边界、第七维审计、DSH 编排与 UX 调研、TS 迁移、门禁效能与开发态隔离等）已连同其消费者卡迁入 [_archive/research/README.md](../_archive/research/README.md)。常青结论均已晋升进 `docs/` 或 `openspec/rejected/`；热窗外的历史题名与卡正文按需通过 `pnpm backlog:history <id>` 从 Git 历史直读。引用归档材料不使研究「复活」。活跃题见上表；归档题名见 [_archive/research/README.md](../_archive/research/README.md)，本页不重复逐文件清单。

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
  [`checks/gates/research.ts`](../../checks/gates/research.ts)：活跃区要求 frontmatter
  `status/opened`、五条 banner、`已定性` 的结论、材料 `topic/intent`；两个 shelf 都查
  索引↔目录双向、题目录子目录闭集（`candidates/` / `diagrams/` / `ux/`）与资产组 ≥2 文件；
  归档区对旧格式保留三行头回退。门禁只证形状，不证证据质量。

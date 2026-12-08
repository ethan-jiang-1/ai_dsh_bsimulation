# research — 研究题与活跃材料

研究按**研究题**组织：一个研究题 = 一个目录 + 一张题名页（`README.md`）。题名页是这轮的
**名头**：回答「研究什么、服务谁、长出了哪些卡、结论是什么、有哪些材料」。材料住在题目录内；
研究收结、最后一个消费者离开后，整个目录原样迁入 [`_archive/research/`](../_archive/research/README.md)。

非权威。研究只解释、质疑或准备 issue；它不授权实现。当前行为住 `openspec/specs/`，拒绝路线住
`openspec/rejected/`，单变更取舍住 `design.md`。状态机见 [_backlog/AGENTS.md](../AGENTS.md)；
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
  活跃卡引用；引用不等于让研究「复活」。

## 索引

| 名头 | 问题 | 消费者 | 材料 |
|---|---|---|---|
| [2026-12-07-typescript-alignment-with-vendor-dsh/](2026-12-07-typescript-alignment-with-vendor-dsh/README.md) | 在 JS/TS/MJS 多形态并存的生态下，DSH 插件仓各层应如何定语言规矩以对齐 vendor/dsh 的 TypeScript 工程体系，如何彻底理顺 TS 与 JS/MJS 互调、DSH 插件系统与运行时的耦合，以及 BizSim 应如何低风险增量落地？ | [01 基座](../_archive/issues/2026-12-07-ts-01-foundation-and-gates.md) → [02 Client](../_archive/issues/2026-12-07-ts-02-client-tsx-and-domain-graph.md) → [03 Host/Lib](../_archive/issues/2026-12-07-ts-03-pack-host-lib-and-lib-distribution.md) → [04 收敛](../_archive/issues/2026-12-07-ts-04-scripts-and-vitest-convergence.md) | 泛化：[dsh-plugin-language-and-ts-architecture.md](2026-12-07-typescript-alignment-with-vendor-dsh/dsh-plugin-language-and-ts-architecture.md)、[cross-repo-adoption-and-exception-guide.md](2026-12-07-typescript-alignment-with-vendor-dsh/cross-repo-adoption-and-exception-guide.md)；本仓：[2026-12-07-bizsim-language-audit.md](2026-12-07-typescript-alignment-with-vendor-dsh/2026-12-07-bizsim-language-audit.md)、[bizsim-typescript-migration-plan.md](2026-12-07-typescript-alignment-with-vendor-dsh/bizsim-typescript-migration-plan.md) |
| [2026-12-07-agent-progressive-disclosure-and-modularity/](2026-12-07-agent-progressive-disclosure-and-modularity/README.md) | DSH 插件仓的长代码与长文档卡在哪个智能体/哪一层，如何合流 Matt skills、`vendor/dsh` 原生方法与本地门禁治理，并沉淀跨仓手册与 Skill？ | — | 泛化：[dsh-plugin-general-playbook.md](2026-12-07-agent-progressive-disclosure-and-modularity/dsh-plugin-general-playbook.md)、[skill-graduation-blueprint.md](2026-12-07-agent-progressive-disclosure-and-modularity/skill-graduation-blueprint.md)；本仓：[2026-12-07-bizsim-surface-audit.md](2026-12-07-agent-progressive-disclosure-and-modularity/2026-12-07-bizsim-surface-audit.md)、[bizsim-remediation-plan.md](2026-12-07-agent-progressive-disclosure-and-modularity/bizsim-remediation-plan.md) |

归档题名见 [_archive/research/README.md](../_archive/research/README.md)。

此前各题（产品旅程、workspace 边界、plugin-as-product、插件生命周期、第七维第一/二/三轮大扫除、
DSH 编排原生契合、测试策略对照、为什么 bug 会漏出、notes 纪律对照、治理棘轮、源码/测试树分组词汇）
的消费者都已落地或转卡，题目录整体迁入归档区。三个题名（治理棘轮、源码/测试树分组词汇、测试树 carrier 对应）
已于 2026-11-16 整目录迁入归档区：其中 `2026-11-15-test-tree-carrier-mirror` 的消费者
[2026-11-15-test-tree-carrier-migration](../_archive/issues/2026-11-15-test-tree-carrier-migration.md)
因阶段 0–2 从未开始、前提已被后续改造作废，经用户决定强制归档。`2026-11-21-e2e-quality` 与
`2026-11-23-preventive-coding-and-detection` 的产出卡全部已结/已修归档，两题于 2026-11-25 整目录迁入
归档区。`2026-11-26-dsh-native-ux-ui` 与 `2026-11-25-dsh-sandbox-escalation` 也均已于 2026-11-26 定性迁入
归档区。`2026-11-29-test-asset-rationality-and-dsh-native` 产出的 4 张测试治理卡与 `2026-11-29-test-strategy-harness-and-agent-eval` 产出的 3 张治理/评测/代谢卡全部已结归档，两题于 2026-11-29 整目录迁入归档区。`2026-11-28-bizsim-decision-workbench-ux` 的产出卡
[bizsim-decision-studio-and-native-ux](../_archive/issues/2026-11-28-bizsim-decision-studio-and-native-ux.md)
与其三个 `cockpit` 变更均已结并归档，题于 2026-12-02 整目录迁入归档区。`2026-12-02-prevention-odds` 的下游 [defect-family-loop](../_archive/issues/2026-12-02-defect-family-loop.md) 与其三件变更（`probe-evidence-rule`、`family-oracle-pilot`、`defect-family-ledger`）均已结并归档，题于 2026-12-03 整目录迁入归档区。`2026-12-04-adr-thickness-and-guardrails` 的下游 [openspec-rejected-and-retire-decisions](../_archive/issues/2026-12-04-openspec-rejected-and-retire-decisions.md) 与其两件变更（`openspec-rejected-constitution-and-migration`、`openspec-rejected-workflow-guardrails`）均已结并归档，题于 2026-12-04 整目录迁入归档区。`2026-12-05-post-ux-escape-autopsy` 的三张产出卡（[dsh-real-boundary](../_archive/issues/2026-12-05-dsh-real-boundary-and-ui-interaction-guards.md)、[new-file-coverage-cap](../_archive/issues/2026-12-05-new-file-coverage-cap-and-dual-track-conformance.md)、[ingest-real-corpus](../_archive/issues/2026-12-05-ingest-real-corpus-and-honest-guardrails.md)）均已结并归档，题于 2026-12-05 整目录迁入归档区。`2026-12-05-ui-ux-regression-prevention` 的两张产出卡（[ui-real-seam](../_archive/issues/2026-12-05-ui-real-seam-tooling-and-invariant-oracles.md)、[client-viewmodel](../_archive/issues/2026-12-05-client-viewmodel-and-session-mode-convergence.md)）均已结并归档，题于 2026-12-05 整目录迁入归档区。`2026-12-06-single-role-preset-surface` 的消费者 [2026-12-06-single-role-zero-choice-preset](../_archive/issues/2026-12-06-single-role-zero-choice-preset.md) 与 [`pack-zero-choice-lead-preset`](../_archive/issues/2026-12-06-single-role-zero-choice-preset.md) 已结并归档，题于 2026-12-06 整目录迁入归档区；`2026-12-06-entry-ux-and-zero-workspace-friction` 的消费者 [2026-12-06-entry-ux-and-zero-workspace-friction](../_archive/issues/2026-12-06-entry-ux-and-zero-workspace-friction.md) 与其两件变更（`entry-de-ide-and-managed-workspace`、`entry-concierge-polish`）均已结并归档，题于 2026-12-06 整目录迁入归档区；`2026-12-06-zero-confusion-decision-desk-ux-v8` 的产出卡 [2026-12-06-ux-v8-zero-confusion-decision-desk](../_archive/issues/2026-12-06-ux-v8-zero-confusion-decision-desk.md) 与其三件变更（`desk-native-purification`、`desk-orthogonal-ia-and-live-run`、`desk-commercial-language-and-closures`）均已结并归档，题于 2026-12-06 整目录迁入归档区；`2026-12-06-dsh-0-2-2-upgrade-assessment` 的产出卡 [2026-12-06-dsh-0-2-2-migration](../_archive/issues/2026-12-06-dsh-0-2-2-migration.md) 与其变更 `dsh-0-2-2-host-migration` 均已结并归档，题于 2026-12-07 整目录迁入归档区；`2026-12-07-dsh-0-2-2-tooling-and-observability` 的产出卡 [2026-12-07-dsh-0-2-2-detective-tooling-and-routes](../_archive/issues/2026-12-07-dsh-0-2-2-detective-tooling-and-routes.md) 与两件变更（`dsh-022-dev-tooling-and-detective-tests`、`cockpit-relative-routes-and-proxy-guard`）均已结并归档，题于 2026-12-07 整目录迁入归档区。`2026-12-07-dsh-0-2-2-tooling-round2` 的产出卡 [2026-12-07-dsh-0-2-2-tooling-round2-hardening](../_archive/issues/2026-12-07-dsh-0-2-2-tooling-round2-hardening.md) 与其两件变更（`dsh-022-round2-contracts-oracles-and-replay`、`host-structured-deny-codes-and-inspector-mirror`）均已结并归档，题于 2026-12-07 整目录迁入归档区。引用归档材料不使研究「复活」。活跃题见上表；归档题名见
[_archive/research/README.md](../_archive/research/README.md)，本页不重复逐文件清单。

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

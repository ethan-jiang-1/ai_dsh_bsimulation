# Design

## Context

- 治理材料的现状：17 行 5 列 catalog 与演进 9 步清单在 `issues-to-openspec.md` `## Step 2`（L59–113）；
  `parseCapabilityCatalog`（`checks/gates/process.mjs:16`）锚定该标题做 1:1 校验；其余引用在
  `config.yaml` ×3、`schema.yaml` 提示、`new-change.mjs` 脚手架提示、根 entry chain（无入口）。
- 用户已决（2026-11-30）：落点 `openspec/` 顶层 `CAPABILITIES.md`；catalog 随迁；闸门锚点与 fixtures 同 change。
- 纯 docs/tooling 平面（无 pack 交付文件、无模型可见面、无 spec delta——`skip_specs: true`）。

## Goals / Non-Goals

- Goals：一个想找就不会错过的入口（entry chain 一跳、`ls openspec/` 可见）；新建程序首次成文且可判定；
  catalog 唯一家；闸门在新锚点保持 1:1 fail-closed；旧引用零死链。
- Non-Goals：不改 change 生命周期/审查规则；不新增 capability；不动 `openspec/specs/`；
  不动 bug-fix.md；不引入第二份 catalog。

## Decisions

- 六块结构（模型一句话 / 决策流 / 新建程序 / catalog / 演进 / 强制 vs 维护）：前五块对应卡内已拍板的内容清单，
  第六块把"硬契约（delta 同路径 + process 门 + validate）"与"软契约（proposal Capabilities 段靠 review）"分开写明。
- 新建程序首次成文：四个正向信号（可观察 / 独立演进 / 独立验证 / 独立发现价值）与卡内上游消化稿的
  切分信号一致；命名规则（kebab-case、领域概念、垃圾桶名禁令——名字要能说出它拒绝什么）；
  开新域门槛 = 同四信号在 domain 尺度 + `D-*` 行。
- 闸门锚点迁移保持解析器语义不变：仍是"标题后第一张表、遇 `### ` 或 fence 截止、5 列/2 列两模式、
  坏行 fail-closed"，只换输入文件与标题（`## Capability Catalog`）；错误消息随文件名更新，fixtures 全量改写。
- issues-to-ops Step 2 改薄指针后保留 `## Step 2.5` 等标题——`process` 门对 method 文件的
  needles（'Change cardinality'、'Change map'、'Step 2.5'）不变。
- glossary 裁决（卡内未决 3）："capability" 是上游 OpenSpec 术语，不进 repo coined 词表；governance
  指针补 `openspec/CAPABILITIES.md`，在该行注明这是上游术语。
- D152 记录落点决定；D150 结论不变、home 链接改指 `CAPABILITIES.md`。

## Alternatives

- 并入 `openspec/AGENTS.md`：拒——契约文档应精简，塞 17 行目录变胖（卡内已拒）。
- `methods/capability.md`：拒——子目录层级，醒目度不足，恰是原问题（卡内已拒）。
- catalog 原地保留在 issues-to-ops：拒——最高频导航物要两跳；前序 change 已拒第二份副本。
- 闸门同时读两处（向后兼容期）：拒——两份 catalog 必然漂移，正是要删的事实副本；一次切换 + fixtures 全改。
- `--conforms-to`：拒——无行为 delta 可 conforms；这是治理文档形状，skip_specs 是正解。

## Risks / Trade-offs

- `process` 门新锚点迁移是本变更唯一的运行时面（gate）；fixtures 全量改写（48 用例）覆盖 2 列/5 列/
  坏行/缺行/active delta 补行，实跑绿；真实树上 `checkProcess` 实跑 PASS（1:1 保持）。
- 新建程序是"成文的家规"，不是新行为；四个信号是判定词，不新增任何自动校验（后续有漂移案例再议门）。
- `openspec/AGENTS.md` 行数预算 60：加 What lives here + Pointers 各一行后 57 行，仍在预算内。
- 上游 `openspec` CLI 不感知 `CAPABILITIES.md`——它是仓库导航物，不是 CLI 输入；`config.yaml`/schema
  才是 CLI 输入，本次只改其中的路径指引。

## Migration Plan

- none: 无运行数据/规格迁移；issues-to-ops Step 2 的目录被**移动**（非复制），同 commit 内完成指向切换，
  不存在两份并存窗口。

## Open Questions

- none

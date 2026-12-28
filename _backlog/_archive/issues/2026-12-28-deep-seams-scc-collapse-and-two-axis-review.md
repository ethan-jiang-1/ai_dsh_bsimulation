---
status: 已结
opened: 2026-12-28
type: Task
review: agent
reviewed: 2026-12-28
reviewer: subagent:a127c95f-63a8-45b1-b3a7-eb2a510b804a
review_note: AC1: packages/bizsim-pack/src/lib/state-core.ts; AC2: packages/bizsim-pack/src/lib/tool-trace-rules.ts; AC3: packages/bizsim-pack/src/lib/brief.ts; AC4: tools/openspec/closeout.ts; AC5: tests/contracts/module-surface.spec.ts
---

# Issue: Wave 3: Collapse 38-file lib SCC, remove lib->host/cockpit edges, and upgrade closeout dual-axis review

> 来源研究：[_backlog/_archive/research/2026-12-28-what-and-eval-not-how-paradigm-shift/README.md](../research/2026-12-28-what-and-eval-not-how-paradigm-shift/README.md)（特别是 [2026-12-28-repo-diagnosis-and-06-mapping.md](../research/2026-12-28-what-and-eval-not-how-paradigm-shift/2026-12-28-repo-diagnosis-and-06-mapping.md)）
> 序列位置：Wave 3 / 4（工程硬功夫与流程减法：零新增第 33 个门禁）

## 问题与期望结果

HEAD `252bcdd9` 实时 AST 导入图审计发现三类结构性硬伤与一类流程盲区：

1. **38 文件 `src/lib/` 值循环（SCC）仅由一条回边支撑**：`packages/bizsim-pack/src/lib/state.ts:3` 静态导入 `deriveCompass`（仅在 `mutateStateWithAudit` 与 `writeCurrent` 中使用），把整个状态/决策/门禁/账本层拖进 38 文件值环；另存在 2 文件环 `gates/read-state.ts <-> gates/record.ts`。
2. **4 条反向分层依赖（`lib -> host/cockpit`）**：`lib/tamper-audit.ts` 与 `lib/trajectory-diagnose.ts` 反向导入 `../host/trace-log.ts` 与 `../cockpit/{process,studio}.ts`，破坏分层边界与单测可独立性；`src/lib/brief.ts` 的注释宣称统一门面但跨层调用方绕行子模块。
3. **审查与开题流程缺乏双轴独立审查与 No-Key 显式阻断规则**：`tools/openspec/closeout.ts#renderReviewPacket` 仍是扁平清单，未区分 `Spec & Behavioral Truth` 与 `Engineering Standards & Code Smells` 双轴新鲜上下文审查；`openspec/methods/issues-to-openspec.md` 缺改码前 Frontier + Pre-agreed Seam 约束；`docs/engineering/evaluation.md` 缺「模型可见改动无 key 须显式阻断而非静默视作通过」的明文。

期望结果：通过最小精确抽取（`state-core.ts` 与 `tool-trace-rules.ts`）把 `src/lib/` 值 SCC 压至 **0**、反向分层边压至 **0**，在 `tests/contracts/module-surface.spec.ts` 固化架构不变量（零新增门禁，`GATE_LIST <= 32`），并将 `renderReviewPacket` 升级为双轴新鲜上下文审查协议。

## 当前情况

- `tests/contracts/module-surface.spec.ts` 精确锁定 `state.ts` 导出集合，`state.ts` 继续 re-export `state-core.ts` 可保持外部导出零变化。
- `checks/gates/openspec.ts` 通过正则读取 `SUPPORTED_SCHEMA_MIN`，需把 `state-core.ts` 排在候选首位。
- `checks/mutants/run.ts` 中 M76/M77 指向 `state.ts` 的 `isTransitionAllowed` 与 `validateState`，抽取后需同步更新路径（M78 留在 `state.ts`）。
- `lib/trajectory-diagnose.ts` 已具备 `projectors` 注入参数，移除对 `../cockpit/{process,studio}.ts` 的静态依赖只需由调用方显式传入。

## 未决问题

- Wave 3 实施前需核查 `gates/read-state.ts <-> gates/record.ts` 的具体互导符号，选择最小抽取破环点，确保 `src/lib/` 值环归零。
- 顺带核查 `hitl/egress.ts -> lib/shell.ts` 是否存在可安全收敛且不违反 `R-060` 的重复耦合。

## 下一步

1. Wave 2 归档后将本卡置为 `待落地`，开出 OpenSpec change `deep-seams-scc-collapse-and-two-axis-review`。
2. 抽取 `state-core.ts` 与 `tool-trace-rules.ts`，解除 `trajectory-diagnose.ts` 静态 `cockpit` 导入，升级 `renderReviewPacket` 与方法文档。
3. 跑通 `test:spec`、`test:checks`、`test:mutants`、`verify:closeout` 并用新版双轴审查协议执行独立审查后归档。

## 方案与取舍

- 已排查 `openspec/rejected/`：`R-001`（不碰 `vendor/dsh/`）、`R-054`（保持无 key CI skip，仅在 `docs/engineering/evaluation.md` 明确模型可见改动宣称行为改善时须有真模型证据或显式报告 `BLOCKED`）、`R-060`（不扩静态 Bash 仿真分支，净 LOC 只减不增）、`R-062`（不新增自然语言注释正则门禁）。
- 取舍：不新增第 33 个 gate；架构无环与无反向分层不变量直接放入既有 `tests/contracts/module-surface.spec.ts`，保持 `GATE_LIST <= 32`。

## OpenSpec 落点

- capability: none: 内部模块分层重构、既有契约面去环与仓内审查/方法文档升级，无外部可观察产品行为变更（`skip_specs: true`）
- 入口: `packages/bizsim-pack/src/lib/state.ts`、`src/lib/trajectory-diagnose.ts`、`src/lib/tamper-audit.ts`、`tools/openspec/closeout.ts#renderReviewPacket`
- 看到: `src/lib/` 静态值导入环数为 `0`；`src/lib/` 指向 `../host/`、`../cockpit/`、`../client/` 的反向导入为 `0`；`state.ts` 导出集合不变；`GATE_LIST <= 32`；`pnpm closeout -- --review-packet <change>` 输出含双轴（Spec vs Standards/Code Smells）与验证纪律。
- 反例: `tests/contracts/module-surface.spec.ts` 新增的 AST 无环/无反向边断言一旦回退立即变红；`tests/checks/openspec/closeout.test.ts` 覆盖双轴 `renderReviewPacket` 输出，回退即红。
- 证据面: `tests/contracts/module-surface.spec.ts`、`tests/checks/openspec/closeout.test.ts`、`pnpm test:mutants`、`pnpm verify:closeout`
- 明确不做: 不改变 `state.json` schema 或业务行为；不修改 `vendor/dsh/`；不新增第 33 个 gate；不改 `class: protected` 门禁或 `R-NNN` 条文。

## Change map

- change_count: 1
- changes: deep-seams-scc-collapse-and-two-axis-review
- why_this_many: 结构破环、去反向依赖与双轴审查升级均属 `skip_specs: true` 的工程底座加固，在同一 change 一次性把架构不变量落入既有 `module-surface.spec.ts` 并用新审查包自审。
- not_split_because: 拆成多个零碎 change 会增加无效 closeout 仪式，反而违背本次减法初衷。
- landing_order: Wave 1 -> Wave 2 -> Wave 3（本卡） -> Wave 4

## 验收标准

- [x] AC1: `state-core.ts` 与 `trace-read.ts` 抽取完成，8 处只读 `ledger.ts` 调用改指 `decisions.ts`，38 文件/15 文件 `src/lib/` 值 SCC 与 `gates/read-state <-> gates/record` 环全部清零（Tarjan SCC = 0）；`state.ts` 与 `trace.ts` 导出表面与 `module-surface.spec.ts` 一致。
- [x] AC2: `tool-trace-rules.ts` 抽取完成，`src/lib/` 指向 `host`/`cockpit`/`client` 的 4 条反向边清零（0 条），`host/trace-log.ts` 保持兼容 re-export，`trajectory-diagnose.ts` 的 `projectors` 由 `probes/analyze/trajectory.ts` 与 `tests/lib/evidence/trajectory-diagnose.spec.ts` 显式注入。
- [x] AC3: `src/lib/brief.ts` 门面导出（`adoptionGuardsRejection`、`ReadinessMissingItem`、`ReadinessSummary`）与跨层调用方（`cockpit/projection.ts`、`hitl/egress.ts`）对齐；`checks/gates/openspec.ts` 与 `checks/mutants/run.ts`（`M50`/`M76`/`M77`/`M78`）同步更新并实跑 4/4 KILLED。
- [x] AC4: `tools/openspec/closeout.ts#renderReviewPacket` 升级为双轴新鲜上下文审查协议并有 `tests/checks/openspec/closeout.test.ts` 测试；`openspec/methods/issues-to-openspec.md`、`docs/engineering/code-discipline.md`、`docs/engineering/evaluation.md` 与 `AGENTS.md`（67 行）更新；`GATE_LIST` = 32（`<= 32`）。
- [x] AC5: `pnpm build:pack`、`module-surface.spec.ts`、`doc-structure.spec.ts`、`doc-contract.spec.ts`、`trajectory-diagnose.spec.ts`、`closeout.test.ts`、`state.e2e.ts`（6/6 files, 100/100 tests）、`M50`/`M76`/`M77`/`M78`（4/4 KILLED）与 `pnpm verify --strict-warnings`（32/32）全绿；全量 `test:mutants` 在 Wave 4 收口执行。

## 落地关联

- change: `deep-seams-scc-collapse-and-two-axis-review` (archived 2026-12-28)

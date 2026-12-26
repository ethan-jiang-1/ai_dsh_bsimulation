---
status: 已结
opened: 2026-12-26
type: Task
review: skipped
reviewed: 2026-12-26
review_note: 2026-12-27 合并关闭：整张内容进 2026-12-27-shape-runtime-contracts，未实施、无独立 change。 AC1: merged — see _backlog/issues/2026-12-27-shape-runtime-contracts.md; AC2: merged — see _backlog/issues/2026-12-27-shape-runtime-contracts.md; AC3: merged — see _backlog/issues/2026-12-27-shape-runtime-contracts.md;
---

# Issue: Deepen the shell touch seam: one interface for 'does this command touch these paths?'


> 2026-12-27 合并进 [`2026-12-27-shape-runtime-contracts`](../../issues/2026-12-27-shape-runtime-contracts.md)；本卡保留原文，仅作重定向。
> 来源研究：[2026-12-26-deep-modules-and-layout-borrowing](../../research/2026-12-26-deep-modules-and-layout-borrowing/README.md) → [hotspot walk 候选 1（Strong）](../../research/2026-12-26-deep-modules-and-layout-borrowing/2026-12-26-hotspot-walk.md)。状态 `推敲中`：候选已定性，公开 interface 尚未由人拍板。

## 问题与期望结果

**问题**：要回答「这条 Bash 会不会动受保护路径」，读者必须在 `src/lib/shell.ts` 的 29 个语法 export 与 `src/hitl/egress.ts` 的 traversal 之间来回跳。

- `shell.ts` 29 个顶层 export；`egress.ts:8-27` 从它 import 18 个，其中 17 个在生产侧只有 egress 一个消费者。`shellCommandTouchesProtected` 的整段 traversal 却住在 `egress.ts:1229-1321`；heredoc 与 statement index 的配对跨 `shell.ts:60-66` ↔ `egress.ts:1249-1290`；`role-guard.ts:467-469` 又经 `egress.ts:1334-1341` 的 `shellCommandMatchesPath` 复用。
- 2026-12-01 以来 `egress.ts` 32 次、`shell.ts` 22 次改动，其中 16 个 commit 同触两文件（`candidates/hotspot-churn.sh`、`candidates/import-graph-scan.mjs`）。
- 测试直接 import tokenizer 内部：`tests/hitl/shell-parser-edge-cases.spec.ts:7-16` import 9 个 helper；`tests/hitl/round8-shell-guard.spec.ts:6` import `shellHeredocParts`。

**期望**：把「按一条路径谓词，这条 shell 是否触碰」收成 shell module 的唯一 seam：从 tokenizer → statement → heredoc/substitution → cwd 的整段 traversal 归它；egress 只留 protected 清单（`egress.ts:199-307`）+ 拒绝文案，role-guard 只提供 worker-owned path predicate。公开面从 29 个语法 export 收小；测试改走公开决策（`shellEgressDecision`，`egress.ts:123`；`answersWriteDecision`，`egress.ts:1497`）。

**明确不做**：不新增静态 Bash 语法、不改 fail-closed（`openspec/rejected/run.md:107-113` R-060）；不做全仓层规则 / no-circular（那是另一个问题，见研究）。

## 当前情况

- 这是 02-deep-modules-and-layout 的 fresh-context hotspot walk 的唯一 Top 推荐；**Deletion Test 过**（删 shell module，egress / role-guard / trace-log 会各自重造语法），**Surface Reduction Test 有条件过**（必须真的把 29 个 export 收小，不能只搬家）。
- 已查 `openspec/rejected/run.md:107-113` 的 R-060：只拒绝「继续扩静态 Bash 模拟器」；本候选不新增语法、不改 fail-closed → 无冲突。`openspec/triggers.md` 无对应挂起项。
- 没有改任何源码；没有 gate 当前覆盖这条 seam（`verify-client-domain-graph` 只管 `src/client`）。

## 未决问题

1. **公开 interface 的形状**：谓词由调用方传（egress 的 protected path 判定、role-guard 的 worker path）还是一个 policy 对象？每个调用方的「触碰」是否同一语义？——这是 02 的 Design It Twice 该解决的问题，**由人拍板**。
2. 是否先用 Design It Twice（≥3 份 fresh-context、互斥约束的 interface）再 `openspec:new`，还是请人直接定 interface？
3. 是否顺带收编 `scanShellWriteTargets`（role-guard 用）与 `shellWriteTargets`（trace-log / tamper-audit 用）这两个旁支入口，还是只收 egress 相关的 18 个？

## 下一步

`owner 拍板 interface 方向` → 写公开 seam 的 characterization/回归测试（先固定现有 permitted/denied 判定）→ 搬 traversal → 删宽 export → 过 `pnpm verify:fast` + 命中 shell guard 的测试 → 独立复核 → 归档。**拍板前不 `openspec:new`，不改源码。**

## 方案与取舍

- **方案 A（报告唯一推荐方向）**：shell module own traversal，公开「给定路径谓词的触碰查询」+ 少数纯决策；egress 只传 protected 列表与拒绝文案，role-guard 传自己的 predicate。只有公开面真变小时才成立（Surface Reduction）。
- **方案 B（淘汰）**：只把 traversal 挪进一个新文件、export 原样保留 — 表面积不减，只是搬家。
- **不能删 shell module**：Deletion Test 过（删它会让 egress / role-guard / trace-log 各自重造语法）。
- 已检查的禁区与挂起项：`openspec/rejected/run.md` R-060（无关）；未找到其它匹配。

## OpenSpec 落点

> 草案，待 interface 拍板后才定稿（`待落地` 前必须填实）。

- capability: `platform/host-runtime`（`ctx.tools.guard()` 的 restricted shell fence 现有 owner；最终以 openspec show 核对）
- 入口: 绑定 case 里 Lead / worker 的 shell guard（`ctx.tools.guard()` → `shellEgressDecision` / `shellCommandMatchesPath`）
- 看到: 同一批 protected / role-owned path 的确认与拒绝结果不变（内部重构，外部行为不变）
- 反例: 现有 hitl shell-guard 测试里的任一 allow/deny 断言变红，或某条 18/29 语法 export 的旧直测仍通过内部 import
- 证据面: `tests/hitl/shell-parser-edge-cases.spec.ts`、`tests/hitl/round8-shell-guard.spec.ts`、`tests/hitl/egress.spec.ts`、`tests/hitl/bash-differential.e2e.ts` 迁移后的公开决策断言
- 明确不做: 不新增 Bash 语法/不扩模拟；不改 `vendor/dsh`；不做全仓 no-circular 或顶层 layering 门禁

## Change map

- change_count: 0
- changes: none
- why_this_many: direct: 已被 2026-12-27-shape-runtime-contracts 整张吸收（合并），不单独落 change
- not_split_because: none: 内容已整张被 2026-12-27-shape-runtime-contracts 吸收，本卡只作旧重定向
- landing_order: none: 不单独落地——见 2026-12-27-shape-runtime-contracts

## 验收标准

- AC1: shell module 的公开 export 集合（由 `module-surface` 式的 pin 或 gate 固定）只包含「按路径谓词查询」「公开决策」与必要常量；egress 的 18 个 import 不再越过这条 interface（等 interface 拍板后给出具体名单）。
- AC2: 现有 shell guard 的 allow/deny 行为逐条不变；`tests/hitl/*shell*`、`egress.spec`、`bash-differential` 全绿。
- AC3: 至少一个「新增受保护路径」类行为只改 shell module 一处即可通过（locality 证据）。

## 落地关联

- change: none (direct: 已被 2026-12-27-shape-runtime-contracts 整张吸收（合并），不单独落 change)

# Issue: run-protocol 拆分 — 先搬 legacy

> 立卡: 2026-10-24 | 状态: 已结 | 类型: Task | 毕业门: 已过 | 可关闭: 是

## 问题与期望结果

`run-protocol` 有 42 条 requirement / 784 行；40 个归档 change 里有 19 个的 delta 落在
它上面。它不是"一个能力"，是"CLI 的一切"：任何改动都要先读完它，`docs/spec-trace.md`
的 42 行也全压在一个文件上，而且 v7/v8 的兼容陈述混在"当前合同"里。

目标形状是四个能力：`run-protocol`（phase / state / writer）、`run-gates`
（check / advance / audit / publish）、`case-artifacts`（identity / evidence / index /
brief）、`legacy-runs`（v7/v8 兼容）。**本卡只做第一段**：把五条 headline legacy
requirement 搬出去。

本卡点名的五条 headline requirement：

1. `Legacy runs keep their contract`
2. `The reference move keeps the v7 gate`
3. `A v8 case starts without later-phase artifacts`
4. `The v8 structure gate follows the current phase`
5. `The v8 frame carries the H0 question`

另有五条 requirement 仍夹带 v7/v8/legacy 子句，但**不在本卡搬**，进入后续
`run-protocol-slim` 的范围：

- `A run carries a write-once identity record`（legacy 例外 + scenario）
- `The validated phase requires the candidate plan gate`（v7 + legacy set）
- `A rerun is a material iteration`（legacy rerun scenario）
- `Research is one approved, frozen batch`（legacy delegate）
- `A v9 case requires the decision brief`（v7/v8 fallback）

这五条是"当前合同 + 兼容子句"的混合体。它们不能用 REMOVED + ADDED 原文搬家，只能用
MODIFIED 拆句；`run-protocol-slim` 必须单独处理，不能塞进本卡的两个 change。

## 方案与取舍

- 按能力分卡、分 change，不做一次大搬家：42 条一起搬会超过新门的 4 条上限，也无法
  一次审完。`N > 3` 是 change 数的 smell，不是"42 条 requirement 可以一次搬"的理由；
  envelope 单独就足以否决大搬家。
- 本卡两个 change，各 ≤4 条，五条 headline 逐条保留原文和 scenario，用 REMOVED +
  ADDED 搬家。
- 后续三段各自开卡（`run-gates` / `case-artifacts` / `run-protocol-slim`），不塞进本卡；
  `run-protocol-slim` 负责上面五条混合 requirement 的 MODIFIED 拆句。
- 不按 CLI 子命令拆：子命令是实现布局，不是合同边界。

## Change map

- change_count: 2
- changes: `legacy-runs-core`, `legacy-runs-frame`
- why_this_many: two reviewable slices of one extraction; the frame slice depends on the core slice landing first
- not_split_because: they create one new capability and share one Purpose; splitting per requirement would make a change factory
- landing_order: core (3 headline requirements) → frame (2 headline requirements)

## 验收标准

- `openspec/specs/legacy-runs/spec.md` exists with a Purpose and the five headline requirements named above, text and scenarios unchanged.
- `run-protocol` no longer carries a headline v7/v8 requirement; the five embedded clauses are listed in the `run-protocol-slim` card and are not claimed by this card.
- `docs/spec-trace.md` still has exactly one row per requirement, including the five moved rows.
- `pnpm openspec:check`, `pnpm test`, and `pnpm verify` green after each change; `pnpm openspec:index` after each archive.

## 落地关联

- change: `2026-10-24-legacy-runs-core` (archived 2026-10-24)
- change: `2026-10-24-legacy-runs-frame` (archived 2026-10-24)

## Trigger scan (closeout 2026-10-24)

None fired; this is a spec/capability move, not a run, page, BP, or model behavior.

- T-001 Finance preset: not fired — no Finance calculator need.
- T-003 Monte Carlo: not fired — no distribution request.
- T-005 model-free replay: not fired — no page regression.
- T-006 project baseline: not fired — no second question or corrected BP.
- T-007 advisory mode: not fired — no real advisory request.
- T-008 execution/retro: not fired — no adopted FINAL or execution request.
- T-009 non-BP input: not fired — no real non-BP request.
- T-010 operator profile: not fired — no ≥3-run repeated preference.
- T-011 reopen closed case: not fired — no closed case needs a second round.
- T-012 compass refresh: not fired — no fresh-agent probe showing stale CURRENT.
- T-014 case tree map: not fired — no fresh-agent probe scanning the tree.


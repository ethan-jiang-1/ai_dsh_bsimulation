# Issue: run-protocol 拆分 — 先搬 legacy

> 立卡: 2026-10-24 | 状态: 已完备 | 类型: Task | 毕业门: 未过 | 可关闭: 否

## 问题与期望结果

`run-protocol` 有 42 条 requirement / 783 行；40 个归档 change 里有 19 个的 delta 落在
它上面。它不是"一个能力"，是"CLI 的一切"：任何改动都要先读完它，`docs/spec-trace.md`
的 42 行也全压在一个文件上，而且 v7/v8 的兼容陈述混在"当前合同"里。

目标形状是四个能力：`run-protocol`（phase / state / writer）、`run-gates`
（check / advance / audit / publish）、`case-artifacts`（identity / evidence / index /
brief）、`legacy-runs`（v7/v8 兼容）。**本卡只做第一段**：把 legacy 的 5 条搬出去。

## 方案与取舍

- 按能力分卡、分 change，不做一次大搬家：42 条一起搬既超过新门的 4 条上限，也无法
  一次审完；`N > 3` 本来就是 re-scope 信号。
- 本卡两个 change，各 ≤4 条，逐条保留原文和 scenario，用 REMOVED + ADDED 搬家。
- 后续三段各自开卡（`run-gates` / `case-artifacts` / `run-protocol-slim`），不塞进本卡。
- 不按 CLI 子命令拆：子命令是实现布局，不是合同边界。

## Change map

- change_count: 2
- changes: `legacy-runs-core`, `legacy-runs-frame`
- why_this_many: two reviewable slices of one extraction; the frame slice depends on the core slice landing first
- not_split_because: they create one new capability and share one Purpose; splitting per requirement would make a change factory
- landing_order: core (3 requirements) → frame (2 requirements)

## 验收标准

- `openspec/specs/legacy-runs/spec.md` exists with a Purpose and the five moved requirements, text and scenarios unchanged.
- `run-protocol` no longer carries any v7/v8 requirement; `docs/spec-trace.md` still has exactly one row per requirement.
- `pnpm openspec:check`, `pnpm test`, and `pnpm verify` green after each change.

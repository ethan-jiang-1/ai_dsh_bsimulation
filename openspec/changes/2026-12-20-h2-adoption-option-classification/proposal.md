# Proposal: 2026-12-20-h2-adoption-option-classification

## Why

Round 1 审计发现 H2 `h2_disposition` 问答的选项分类器把 `value: '1'` 的 adopt 选项当作非 adopt，且标签 `1. Adopt (no revision needed)` 被 `revision` 正则误判为修订；因此带 adopt 同义字的 H2 问题绕过了 adoption guard。契约要求 H2 的 adopt 选项必须经过既有的 adoption 守卫，而不是依赖选项字段形状。

## 可观察断言

- 入口: Lead 的 `ask_user_question` 调用在 `checkpointAskDecision` 中对 `h2_disposition` 选项的分类。
- 看到: value / protocol_option / label 任一通道表达 adopt 的选项都触发区分别为 adopt 的 adoption guard；value 为 `1` 或标签含 `(no revision needed)` 不再绕过。
- 反例: 恢复 `value !== '' || protocol_option !== ''` 的提前返回、或恢复不裁剪 `no revision needed` 的旧文本正则，命名回归会先红。

## What Changes

- `questionOffersAdopt` 检查标签，不再因非空 value/protocol_option 提前排除；`classifyAskOptionText` 不把 `no revision needed` 的标准 adopt 标签误判为修订。
- 明确不做：任何决策选项的 phase 合法性或 `adoptionGuardsRejection` 规则扩展（沿用既有守卫）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/hitl/egress.ts`, `tests/hitl/round1-host-guard-boundary.spec.ts`
- Compatibility: 只收紧 admit 绕过，不改变非 adopt 选项仍可用的语义。
- Acceptance: 命名 H2 adopt 角色回归，以及既有 `tests/hitl/checkpoint-ask-guard.spec.ts`。

## Decomposition

- source_issue: `BUG-819-checkpoint-ask-h2-adoption-guard-bypass`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: One option-classification rule decides whether the existing H2 adoption guard applies.
- not_split_because: Single card and single contract rule.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/hitl/egress.ts`
- seam: gate
- bounded question: Does every option spelling that offers H2 adoption necessarily pass through the adoption guard?
- adjacent contracts: `run/protocol`, `run/gates`, `artifacts/decision-brief`
- evidence seam: `tests/hitl/round1-host-guard-boundary.spec.ts`
- not in scope: H2 decision text rendering, any change to adoption guard thresholds
- triggered policies: `openspec/rejected/run.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/hitl/egress.ts`
- discovery entry: `openspec/specs/run/gates/spec.md`
- earliest capture layer: `tests/hitl/round1-host-guard-boundary.spec.ts`

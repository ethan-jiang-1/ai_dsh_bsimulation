# Proposal: 2026-12-22-round4-contract-truth-remediation

## Why

Round 4 的 16 个有效缺陷共享同一条系统事实合同：gate、转换器、projection、pack、CLI 和 client 必须从权威结构化值推导并 fail closed，不得把占位/前缀/错误列/缺失子会话当有效，也不得静默丢失或隐藏合同已要求的错误。前一 change 已修复四个占位值缺陷；本 change 负责其余有效缺陷。BUG-958 经语义复核为误报并已撤卡，不在本 change 中。

## 可观察断言

- 入口: 真实 `bsim check --gate ...`、`bsim pack`、`bsim brief`、`bsim ingest`、`runGate`、导出 projection/stage/client normalizer。
- 看到: 合同无效输入被点名拒绝；合法输入与边界保持；人类/机器视图与所属 gate 给出同一事实。
- 反例: 逐卡回退对应修复 hunk 时，其独立永久回归 RED，恢复后 GREEN。

## What Changes

- gate/reference：按表头读 evidence_refs，扫描 Evidence map 全部 D-ID，拒绝目录作为 named evidence，精确校验 coverage route。
- brief 消费面：数字推荐解析为选项 label；projection 加入 brief gate 错误；pack 纳入 FINAL placeholder gate 拒绝。
- ingest：保留 CSV/XLSX 超过 64 列的数据；短但真实的文本层 PDF 不再误判 image-only scan。
- contract surfaces：settings 错误便携化；Panel 接受常见诚实一致措辞；现金流 header 拒绝带 period 的币种；PEV 日志识别有界 for-loop 改写；trace 报告不可读 catalog child；`pack --json --out` 不静默忽略；blocked answered route 在 Decide 显示。
- 明确不做：不改任何现行合同条款，不修 vendor/dsh，不做无关重构，不将 BUG-958 的未解决/已解决语义混淆。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/{cockpit/routes.ts,cockpit/projection.ts,lib/{brief-render.ts,pack.ts,trace.ts,ingest.ts,ingest-ooxml.ts,ingest-pdf.ts},lib/gates/{panel.ts,pev.ts,sources.ts,final.ts},lib/methods/what-if.ts,shared/methods/multi-period-cashflow.ts,client/contract/{format.ts,stage-spine.ts},scripts/bsim/commands/pack.ts}` and `tests/lib/gates/round4-field-semantics.spec.ts` plus affected existing suites.
- Compatibility: no schema change; invalid inputs become rejected and valid boundaries preserved.
- Acceptance: per-card RED→GREEN and prove-red; targeted suites, full spec/e2e/checks via closeout, verify:fast, independent review.

## Decomposition

- source_issue: `BUG-942-run-settings-get-leaks-absolute-workspace`
- change_count: 1
- this_change: 1/1
- carried_issues: `BUG-945-panel-rejects-unanimous-approves-prose`, `BUG-949-cashflow-period-unit-currency-mismatch`, `BUG-950-pev-loop-variable-masks-lead-tamper`, `BUG-953-sources-gate-reads-evidence-by-position`, `BUG-954-ingest-columns-truncated-without-note`, `BUG-955-numeric-recommended-not-rendered`, `BUG-957-coverage-route-prefixes-pass`, `BUG-959-stale-brief-projection-omits-gate-errors`, `BUG-960-final-evidence-column-unresolved-did`, `BUG-961-final-evidence-directory-accepted`, `BUG-963-short-text-pdf-misclassified-scanned`, `BUG-964-trace-omits-unreadable-extra-child`, `BUG-965-pack-ignores-brief-placeholder-rejection`, `BUG-966-pack-json-ignores-out`, `BUG-967-blocked-reviewed-route-shown-at-review`
- why_this_many: 16 cards share the single rule that system truth is derived from authoritative values and fails closed; separate owner subfamilies each keep an independent regression.
- not_split_because: one reviewable landing is the established repository cluster shape (Round 3 precedent); one change avoids duplicate archive/review overhead while each bug retains per-card proof.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib`
- seam: gate
- bounded question: do gates, projections, conversions and CLI surfaces derive truth from the authoritative values and preserve valid boundaries?
- adjacent contracts: `openspec/specs/cockpit/{projection,ui}/spec.md`, `run/{gates,protocol,lifecycle}/spec.md`, `artifacts/{basis,scenarios,decision-brief,expert-panel}/spec.md`
- evidence seam: `tests/lib/gates/round4-field-semantics.spec.ts` plus named per-card regressions
- not in scope: `vendor/dsh`, new spec clauses, unrelated refactors, withdrawn BUG-958
- triggered policies: `openspec/rejected/run.md`, `openspec/rejected/cockpit.md`, `openspec/rejected/artifacts.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the owning gate/consumer modules named in Impact
- discovery entry: named permanent regressions
- earliest capture layer: real gate/CLI/exported function boundaries

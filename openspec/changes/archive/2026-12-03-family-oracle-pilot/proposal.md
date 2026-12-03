# Proposal: family-oracle-pilot

## Why

Per `_backlog/issues/2026-12-02-defect-family-loop.md` (2/3), after R2 landed most F1/F2a/F2b/F4-enum/F5/F6 guards, three compact oracle seeds remain missing: (1) a committed `known-bad` fixture workspace verifying `probes/e2e/consistency.mjs` flags `failing === 1` end-to-end (`probe-evidence-rule`), (2) an `fs.readSync` byte-count scaling bound for F3 (`session-log-cost.spec.mjs`) instead of wall-clock timing, and (3) a gate-level EN↔ZH + currency-label metamorphic pair for F4 (`bilingual-gates.spec.mjs`).

## 可观察断言

- 入口: `tests/lib/cockpit/consistency-oracle.spec.mjs`, `tests/lib/cockpit/cockpit.e2e.mjs`, `tests/lib/evidence/session-log-cost.spec.mjs`, `tests/lib/gates/bilingual-gates.spec.mjs`
- 看到: `consistency.mjs` 在 committed `tests/fixtures/consistency-known-bad` 上返回 `failing === 1` 且 exit 1；F3 `fs.readSync` 字节计数证明大日志只读有界前缀；F4 EN↔ZH + 币种标签蜕变对在无缺陷时同过、注入结构缺陷时同红。
- 反例: 若撤掉 `consistency.mjs` 的异常捕获、`session-log.mjs` 的前缀字节上限或门禁的双语对称逻辑，对应测试立即红灯。

## What Changes

- `probes/e2e/consistency.mjs` & `tests/fixtures/consistency-known-bad/`: export `judge` and add a committed 3-case fixture workspace (`case-clean`, `case-superseded`, `case-bad`), verified in `consistency-oracle.spec.mjs` and `cockpit.e2e.mjs`.
- `tests/lib/evidence/session-log-cost.spec.mjs`: add `fs.readSync` byte-counting scaling test across `N=10` vs `N=100` large valid zstd session logs.
- `tests/lib/gates/bilingual-gates.spec.mjs`: add a multi-gate (`frame`/`basis`/`sources`/`assessment`/`panel`/`final`) EN↔ZH + currency-label metamorphic pair.
- 明确不做：不改变 `packages/bizsim-pack/src/` 运行时行为；不重复已落地的 F2a/F2b/F5/F6 资产；不把 `consistency.mjs` 接入 PR 门禁。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `probes/e2e/consistency.mjs`, `tests/fixtures/consistency-known-bad/runs/case-clean/CURRENT.md`, `tests/fixtures/consistency-known-bad/runs/case-clean/RUN_RECORD.md`, `tests/fixtures/consistency-known-bad/runs/case-clean/decisions/DECISIONS.md`, `tests/fixtures/consistency-known-bad/runs/case-clean/frame/GOAL.md`, `tests/fixtures/consistency-known-bad/runs/case-clean/input/BP.md`, `tests/fixtures/consistency-known-bad/runs/case-clean/state.json`, `tests/fixtures/consistency-known-bad/runs/case-superseded/CURRENT.md`, `tests/fixtures/consistency-known-bad/runs/case-superseded/RUN_RECORD.md`, `tests/fixtures/consistency-known-bad/runs/case-superseded/decisions/DECISIONS.md`, `tests/fixtures/consistency-known-bad/runs/case-superseded/frame/GOAL.md`, `tests/fixtures/consistency-known-bad/runs/case-superseded/input/BP.md`, `tests/fixtures/consistency-known-bad/runs/case-superseded/state.json`, `tests/fixtures/consistency-known-bad/runs/case-bad/RUN_RECORD.md`, `tests/fixtures/consistency-known-bad/runs/case-bad/state.json`, `tests/lib/cockpit/consistency-oracle.spec.mjs`, `tests/lib/cockpit/cockpit.e2e.mjs`, `tests/lib/evidence/session-log-cost.spec.mjs`, `tests/lib/gates/bilingual-gates.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: test/probe-only change (`skip_specs: true`); zero runtime pack changes
- Acceptance: all 4 test files pass + `pnpm test:checks` (`suite-discovery`) + `pnpm verify:fast` pass

## Decomposition

- source_issue: `2026-12-02-defect-family-loop`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: 三件独立可验收——规则（docs）、剩余种子（测试资产）、账本（tooling/流程）；F2a/F6 已在 R2 归档。
- not_split_because: F1/F3/F4 剩余三颗低成本种子同属本次机制级测试资产 pilot。
- landing_order: probe-evidence-rule -> family-oracle-pilot -> defect-family-ledger

## Change Focus

- primary owner: `tests/lib/cockpit/consistency-oracle.spec.mjs`
- seam: gate
- bounded question: 剩余 F1/F3/F4 家族种子如何以 <2s 确定性断言补齐，同时验证 `consistency.mjs` 在 committed known-bad fixture 上真正判红？
- adjacent contracts: `probes/e2e/consistency.mjs`, `tests/lib/evidence/session-log-cost.spec.mjs`, `tests/lib/gates/bilingual-gates.spec.mjs`
- evidence seam: `tests/lib/cockpit/consistency-oracle.spec.mjs` + `tests/lib/cockpit/cockpit.e2e.mjs` + `tests/lib/evidence/session-log-cost.spec.mjs` + `tests/lib/gates/bilingual-gates.spec.mjs`
- not in scope: `packages/bizsim-pack/src/`, `vendor/dsh`
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tests/lib/cockpit/consistency-oracle.spec.mjs`
- discovery entry: `pnpm probe:consistency -- --workspace tests/fixtures/consistency-known-bad`
- earliest capture layer: `tests/lib/cockpit/consistency-oracle.spec.mjs`

# Design

## Context

Round 1 的 closeout 证据缺口来自两条真实事实：`pnpm verify` 不运行测试 lane，而 `checkChangeShape` 的 `unrunEvidenceErrors` 只检查「任务已勾选但 kind 写未执行」，没有检查 `实际跑了什么` 是否包含完整测试 lane。E/F/G 修复在 verify PASS 之后仍被 `test:spec`（3 red）和 `test:e2e`（8 red in 5 files）打回，最终由独立 reviewer 和补跑发现。

- Checked rejected: R-052 (don't prove gates with internal helper suites or skip tests silently) and R-053 (don't silently weaken coverage/baseline or expand default local matrices); the change stays additive to closeout evidence and does not touch coverage/mutants/pre-push routing.

## Goals / Non-Goals

- Goal: make "we ran the complete affected test lanes" a visible, enforced closeout claim for shipped-code changes, with one command to execute and a small shape gate to catch omission.
- Non-Goal: not a tamper-proof execution ledger; not changing the existing `verify`/pre-push/CI matrix split; not fixing any tests themselves.

## Decisions

1. **Add one command, not a hidden expansion**: `package.json` adds `verify:closeout` = `pnpm verify && pnpm test:spec && pnpm test:e2e`. `verify` remains structural; pre-push/CI routes remain as `2026-12-13-prepush-lane-scope` designed. This is the executable closeout entry documented in `docs/engineering/dev-loop.md` and `docs/engineering/testing.md`.
2. **Gate the declaration only where it matters**: `closeoutLaneEvidenceErrors` runs inside `checkChangeShape` after `unrunEvidenceErrors`. It applies only when all task boxes are checked and `影响面`, parsed with the same `extractDeclaredPaths`/`normalizeRepoPath` as impact reconciliation, contains a real path under `packages/bizsim-pack/src` or `packages/bizsim-pack/scripts` (including bare directory tokens). It requires a non-negated mention of either both `test:spec` + `test:e2e`, or `pnpm test` / `verify:closeout` in `实际跑了什么`, and rejects a contradiction that lists a required lane under `未执行的检查`. Prose paths in parentheses do not trigger; docs/tools-only changes are untouched.
3. **No second execution ledger**: no runtime report or mtime/hash attestation is added. The gate enforces that the author records the right lanes; it does not pretend to prove their results. That keeps the change small and avoids a new state source.
4. **Tests at the gate seam**: `tests/checks/openspec/archive-change.test.ts` gains explicit failures for core-impact/missing lanes and passes for both-lane names, combined commands, and test-only impact.

## Alternatives

- Promote to openspec/rejected/: no (this extends existing closeout evidence policy, no new process route)
- Not chosen: putting `test:spec`/`test:e2e` into default `verify`; that would change the documented gate tier cost and violate the prior pre-push lane-scope decision. Not chosen: require global `pnpm test` for all documents-only changes; the gate exempts non-shipped impact. Not chosen: add a runtime test report gate; that needs a new trusted state path and is larger than the observed omission.

## Risks / Trade-offs

- The text check can be satisfied without actually running suites; like any self-reported field it is not proof of execution. `verify:closeout` gives an honest local command and the mismatch is visible to reviewer; a future stronger evidence ledger would be a separate decision.
- The check could false-positive if a legitimate source change truly needs no e2e; authors should explicitly record the unrun reason in `未执行的检查` and the reviewer can decide. It only fires after tasks are checked, so no work-in-progress block.
- `pnpm verify:closeout` repeats `verify` which an author may already have run; cost is a few seconds vs the missed failure risk.

## Migration Plan

none

## Open Questions

none

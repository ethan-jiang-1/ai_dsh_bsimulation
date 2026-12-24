# Proposal: batch-bug-fix-closeout-contracts

## Why

Round 6/7 batch bug-fix closeout stayed longer than implementation. The 2026-12-24 research check recorded six contract conclusions on issue `2026-12-24-batch-bug-fix-closeout-contracts`. This change lands those contracts without lowering gate floors.

## 可观察断言

- 入口: `pnpm closeout -- --apply`, `pnpm backlog:reverse-patch`, `pnpm backlog:prove-red --batch`
- 看到: `_backlog` card-body edits no longer punch `test:spec` / `test:e2e` receipts; reverse-patch can write the fence; skipped carried cards stay visible; batch prove-red can bucket identical patches and write per-card RED/GREEN.
- 反例: key `test:e2e` as code-only; treat `skippedCarried` as all closed; merge different patches on the same file; skip per-card RED then GREEN.

## What Changes

- Split closeout receipt keys by each command's actual read-set.
- Keep the static reverse-patch fence and add `reverse-patch --write`.
- Keep both closeout entries legal; make `skippedCarried` visible as still-open cards; document `closeout --apply` as the default path.
- Bucket identical `prove-red --batch` patches and add `--write-cards`.
- Document that a pack change still records `test:spec` + `test:e2e`, and that 8–15 is a process heuristic.
- 明确不做：git-ref live cards; a weaker wave-closeout gate; making `closeout --apply` the only legal entry; treating 8–15 as a hard cap; product spec changes.

## Capabilities

### New Capabilities

- none: tooling/docs closeout contracts, `skip_specs: true`

### Modified Capabilities

- none: no product behavior change

## Impact

- Owner files: `tools/dev/closeout-receipt.ts`, `tools/backlog/reverse-patch.ts`, `tools/backlog/prove-red.ts`, `tools/openspec/closeout.ts`, `tools/openspec/archive-change.ts`, `docs/engineering/dev-loop.md`, `openspec/methods/bug-fix.md`
- Compatibility: existing receipt slots miss until re-recorded; `docsDigest` still covers `_backlog` for `verify*`.
- Acceptance: issue AC1–AC6 with targeted `tests/checks/**/*.test.ts` evidence.

## Decomposition

- source_issue: `2026-12-24-batch-bug-fix-closeout-contracts`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: the six items are one closeout/proof contract family
- not_split_because: splitting by tool vs docs would break the same closeout path
- landing_order: batch-bug-fix-closeout-contracts

## Change Focus

- primary owner: `tools/dev/closeout-receipt.ts`
- seam: tooling
- bounded question: can closeout receipts, reverse-patch refresh, skipped carried cards, and batch prove-red follow the six settled contracts without lowering per-card RED→GREEN or pack `test:spec` + `test:e2e`?
- adjacent contracts: R-049, R-050, R-053, R-061
- evidence seam: `tests/checks/dev/closeout-receipt.test.ts`, `tests/checks/backlog/reverse-patch.test.ts`, `tests/checks/backlog/prove-red.test.ts`, `tests/checks/openspec/closeout.test.ts`
- not in scope: git-ref live cards; wave-closeout gate rewrite; product pack behavior
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tools/dev/closeout-receipt.ts`
- discovery entry: `docs/engineering/dev-loop.md`
- earliest capture layer: L0 `tests/checks/**/*.test.ts`

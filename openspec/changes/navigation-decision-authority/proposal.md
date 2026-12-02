# Proposal: navigation-decision-authority

## Why

`packages/bizsim-pack/src/lib/navigation.mjs` (`nextAction`, `phaseSkill`, `reviewedGate`) re-derives decision acceptance with hardcoded `if` chains instead of consulting `decisionRejection` (`BUG-357`). As a result:
- On an already-`blocked` run, `nextAction` advises `Record block_disposition block|resume|supersede.`, even though the writer rejects `block` (`run is already blocked`).
- On a `decision_review` run at `phase=reviewed` with `reviewRoute='candidates'` and a legacy `candidateDisposition`, `nextAction` advises recording H2 and advancing to `closed`, `phaseSkill` returns `'deliver'`, and `reviewedGate` returns `target: 'closed'` — all rejected by the writer (`candidate_disposition on the candidates route is recorded at validated`).

## 可观察断言

- 入口: `bsim status` (`CURRENT.md` compass via `navigation.mjs::nextAction`, `phaseSkill`, `deriveCompass`)
- 看到: A blocked run advises `Record block_disposition resume|supersede.` (never `block`), and a `decision_review` run at `reviewed` on `review_route=candidates` (even with legacy `candidateDisposition`) advises `candidate` / PEV-C instead of H2/deliver.
- 反例: Reverting `navigation.mjs` to hardcoded `if` chains makes `tests/lib/run/navigation.spec.mjs` fail red.

## What Changes

- Move the pure `DECISION_OPTIONS`, `DECISION_PHASES`, and `decisionRejection` predicate (with optional `{ route }` override for pure callers) into `packages/bizsim-pack/src/lib/decisions.mjs` and re-export them verbatim from `packages/bizsim-pack/src/lib/ledger.mjs` (zero circular import with `state.mjs`, zero module-surface drift).
- Route `navigation.mjs::nextAction`, `phaseSkill`, and `reviewedGate` through `decisionRejection` / `DECISION_OPTIONS`.
- Add `tests/lib/run/navigation.spec.mjs` (`BUG-357` permanent regression), align `tests/lib/run/navigation.e2e.mjs:35`, and refresh `checks/test/suite-census.json`.
- 明确不做：Cockpit projection/process/consistency fixes (`BUG-369..377`) are handled in the companion Cluster C2b change; static CLI pending-block stderr prompts in `scripts/bsim/commands/lifecycle.mjs:134` and `ledger.mjs:68` were swept and kept out of scope for `navigation.mjs` compass derivation.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`, `packages/bizsim-pack/src/lib/navigation.mjs`
- Tests: `tests/lib/run/navigation.spec.mjs`, `tests/lib/run/navigation.e2e.mjs`, `checks/test/suite-census.json`
- Compatibility: `ledger.mjs` pinned module surface unchanged; all other `nextAction` / `phaseSkill` / `nextGate` outputs unchanged.
- Acceptance: `tests/lib/run/navigation.spec.mjs` RED before fix and GREEN after; `pnpm backlog:prove-red BUG-357-navigation-rederives-decision-advice` RED -> GREEN; `pnpm verify:fast` PASS; independent review PASS.

## Decomposition

- source_issue: `BUG-357-navigation-rederives-decision-advice`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: Solo change matching `BUG-357`'s already-decided `修就绪` grouping (its surface is `bsim status` / compass navigation rather than cockpit projection).
- not_split_because: Single bug, single compass reader owner.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/navigation.mjs` (consulting `decisions.mjs::decisionRejection`)
- seam: protocol
- bounded question: Ensure compass advice, entry skill, and reviewed gate never suggest a decision option or H2 route that `decisionRejection` refuses.
- adjacent contracts: `cockpit/projection::The pending decision a projection reports is one the writer accepts`
- evidence seam: `tests/lib/run/navigation.spec.mjs`, `tests/lib/run/navigation.e2e.mjs`
- not in scope: Cockpit projection / process / cases (`BUG-369..377`)
- triggered policies: `openspec/methods/bug-fix.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/navigation.mjs`
- discovery entry: `bsim status` / `CURRENT.md`
- earliest capture layer: `tests/lib/run/navigation.spec.mjs`

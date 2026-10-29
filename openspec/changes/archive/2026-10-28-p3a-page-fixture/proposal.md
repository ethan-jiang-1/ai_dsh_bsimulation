# Proposal: 2026-10-28-p3a-page-fixture

## Why

Phase 3's P3a spike reached a real DSH page and Decision document with a
sanitized session fixture, but it was manual. The missing piece was the Chinese
`搜索会话` aria label; without it the sidebar looked empty. This change makes the
fixture reproducible and removes the manual cache/session setup.

## What Changes

- Add `probes/e2e/dsh-page.mjs`: temp `bsim setup` home/profile, synthetic case,
  sanitized session log/cache/workspace, `page-replay` Decision assertion.
- Add tracked sanitized fixtures under `tests/fixtures/page/`.
- Fix `page-replay` to match `Search sessions` and `搜索会话`; add deterministic
  websocket close/exit so a failure does not hang.
- Add `pnpm test:page:dsh`; optional `workflow_dispatch` CI job (npm dsh + Chrome).
- 明确不做：no credentials, no model, no real BP, no claim of full DSH slot
  hydration beyond the observed Decision page.

## Capabilities

### New Capabilities

- none: test infrastructure only.

### Modified Capabilities

- none: `skip_specs: true`.

## Impact

- Owner files: `probes/e2e/dsh-page.mjs`, `tests/fixtures/page/`,
  `probes/e2e/page-replay.mjs`, `package.json`, workflow.
- Compatibility: none; P3b `pnpm test:page` remains.
- Acceptance: `pnpm test:page:dsh` green with report/PNG; 647 tests; 13 gates.

## Decomposition

- source_issue: `2026-10-28-p3a-page-fixture`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one fixture+probe seam; the aria fix is required by the gate.
- not_split_because: a fixture without the gate or vice versa cannot be verified.
- landing_order: 2026-10-28-p3a-page-fixture

## Change Focus

- primary owner: repo test infrastructure
- seam: config
- bounded question: can a fresh DSH home/profile open a real Decision page from a
  sanitized session fixture without a model or credentials?
- adjacent contracts: `page-replay`, `tests/helpers/run.mjs`, `bsim setup`
- evidence seam: real page `surface=document`, report + PNG
- not in scope: full host slot hydration, model turn, real BP
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/e2e/`
- discovery entry: `pnpm test:page:dsh`
- earliest capture layer: the real Decision page

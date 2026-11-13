# Proposal: product-file-floor

## Why

The coverage gate kept a path list: 83 known files passed as long as the lcov
had a record for them, however low the coverage. Only a new file faced a floor,
and the client half had a number (68.34/68.22/72.57) that no gate read. The
research's answer was a per-file floor plus named exemptions; this change
implements it — but not as percentages.

Two identical coverage runs were measured before choosing the mechanism:
uncovered **line sets** differed by 2 lines, uncovered **branch sets** by 223
entries, and total branch coverage by ~0.15pp. Per-file percentage floors are
therefore a flake generator (the original ratchet was removed for 1–12pp
swings). The stable absolute form is a per-file ledger of **uncovered lines**:
each file records how many it may have, with a 2-line allowance for the observed
jitter. A test that stops covering lines raises the count past the ledger and
fails, naming the lines.

## 可观察断言

- 入口: delete one test from `tests/lib/gates/posture.spec.mjs` and run
  `pnpm test:coverage`.
- 看到: `coverage: FAIL (host, 1 error(s))` with
  `packages/bizsim-pack/src/lib/gates/trace.mjs: 11 uncovered line(s) exceed the
  ledger's 5 (18, 19, 20, …)`; restore the test and the gate is
  `coverage: PASS (host, 87 file(s))`. The client scope is symmetric:
  `pnpm test:coverage:client` ends with `coverage: PASS (client, 18 file(s))`.
- 反例: the deleted test uncovered 11 lines in a file whose ledger allowed 5;
  the gate named the file and the lines, not a percentage. `--update` records a
  reviewed gap; it never raises an existing ledger.

## What Changes

- `checks/quality/coverage-gate.mjs`: format 3 — per-file `maxUncovered`, a
  2-line allowance (5 for the client), total branch floors 85.5 / 66, exemptions
  as `{ reason, remove }`, and `--update` that only ratchets the ledger down.
- `checks/quality/coverage-baseline.json`: 87 host files + 18 client modules.
- `checks/verify/coverage.mjs`: `--client` uses `lcov-client.info` and the client
  module list; `--update` per scope preserves the other scope.
- `package.json`: `posttest:coverage:client`; the client coverage command now
  ends with its own gate.
- `.github/workflows/release-canary.yml`: the keyless job runs
  `pnpm test:coverage:client` beside `pnpm test:coverage`.
- `tests/checks/coverage-gate.test.mjs`: ledger red/green, new file, missing
  record, stale path, exemptions, total branch, update ratchet, client scope,
  v2 refusal.
- Docs: `checks/README` and `tests/README` describe the ledger and the scopes.
- 明确不做：no per-file percentages (measured flaky); no branch ledger (223
  flips); no lowering of the host total branch floor 85.5; no backfill beyond
  the recorded ledger.

## Capabilities

### New Capabilities

- none: the change shapes the coverage gate; no product capability moves.

### Modified Capabilities

- none: no delta spec; the change is `skip_specs: true`.

## Impact

- Owner files: `checks/quality/coverage-gate.mjs`,
  `checks/quality/coverage-baseline.json`, `checks/verify/coverage.mjs`,
  `package.json`, `.github/workflows/release-canary.yml`,
  `tests/checks/coverage-gate.test.mjs`, `tests/checks/coverage-scope.test.mjs`,
  `checks/README.md`, `tests/README.md`.
- Compatibility: the host floor stays 85.5; a file's ledger starts at the
  observed uncovered count + 2 (5 client), so existing debt is recorded, not
  hidden. A new file with uncovered lines fails until `--update` records them
  with review.
- Acceptance: the red control above; both gates pass; the full suite.

## Decomposition

- source_issue: `2026-11-13-product-file-floor`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: the gate, the baseline, the client scope, CI, and the negatives
  are one measurement contract; a ledger without a gate is a report, a gate
  without a ledger is a percentage.
- not_split_because: the scope split and the client gate share the same
  `checkCoverage`; landing one without the other would leave the client number
  unread again.
- landing_order: `product-file-floor`

## Change Focus

- primary owner: `checks/quality/coverage-gate.mjs`
- seam: gate
- bounded question: can every product file's uncovered lines be accounted for
  without percentage flake, and does the client half enter the same gate?
- adjacent contracts: the coverage runner, CI, `checks/README`, `tests/README`.
- evidence seam: `tests/checks/coverage-gate.test.mjs` + the red control.
- not in scope: per-file percentages, branch ledger, lowering the host floor.
- triggered policies: none: tooling change, no policy file.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/quality/coverage-gate.mjs`
- discovery entry: `coverage: FAIL (host|client)` and the named lines
- earliest capture layer: the pure gate tests

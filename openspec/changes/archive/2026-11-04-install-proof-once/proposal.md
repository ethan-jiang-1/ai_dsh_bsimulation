# Proposal: 2026-11-04-install-proof-once

## Why

`pack-install` is a real gate in `pnpm verify`: it packs the tarball, installs
it into a clean profile, composes the standalone profile, and checks the
surface. `the removed install-gate test` then calls `checkPackInstall`
again, adding 24.3s to every `pnpm test`; CI's `test:coverage` runs the same
suite a second time. The install proof is paid two to three times per boundary.

The spec trace still needs a proof for the two `distribution` install
requirements. A test is not the only deterministic proof: the registered
`pack-install` gate runs on every `pnpm verify`, and its failure is visible in
the verify report.

## What Changes

- `checks/gates/index.mjs` exports `GATE_LIST`; `runAllGates` uses it.
- `tests/contracts/spec-trace.test.mjs` accepts `gate: <name>` and asserts the
  name is registered. It still rejects a missing file/test for the path form.
- `docs/spec-trace.md`'s two distribution install rows use `gate: pack-install`.
- `the removed install-gate test` is deleted; `pnpm test` no longer runs the
  real install. `pnpm verify` remains the only real install.
- READMEs/guides stop saying a test re-runs the install; D109 records the
  decision.
- 明确不做：a verify-report cache (removed in D107), an install-test copy in
  another suite, or a `gate:` proof that is not a registered gate.

## Capabilities

### New Capabilities

- none: repository tooling and proof format.

### Modified Capabilities

- none: `skip_specs`; no product behavior changes.

## Impact

- Owner files: `checks/gates/index.mjs`, `tests/contracts/spec-trace.test.mjs`,
  `docs/spec-trace.md`, `the removed install-gate test` (removed),
  `tests/README.md`, `checks/README.md`, `dev/README.md`, `AGENTS.md`,
  `docs/guides/67-dsh-pack-conformance.md`, `docs/decisions.md`.
- Compatibility: no artifact/schema change; `pnpm test` loses one gate re-run;
  `pnpm verify` still runs it; spec-trace keeps one proof per requirement.
- Acceptance: `GATE_LIST` exported; gate proof accepted/rejected correctly; no
  install test; `pnpm test` and `pnpm verify` green; D109 present.

## Decomposition

- source_issue: `2026-11-04-install-proof-once`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: gate list, proof format, spec rows, test removal, and docs are
  one proof-ownership change.
- not_split_because: adding the format without deleting the duplicate has no
  saving; deleting the test without the format breaks spec-trace.
- landing_order: none

## Change Focus

- primary owner: `checks/gates/index.mjs` + `docs/spec-trace.md`
- seam: gate
- bounded question: can a registered gate be the one deterministic proof of an
  install requirement without a duplicate test?
- adjacent contracts: spec-trace proof syntax; CI/push test suite
- evidence seam: `tests/contracts/spec-trace.test.mjs`, `pnpm verify`,
  `pnpm test`
- not in scope: caching, a new gate, changing `pack-install` itself
- triggered policies: `openspec/policies/evidence-and-claims.md`,
  `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/index.mjs` + `docs/spec-trace.md`
- discovery entry: `tests/contracts/spec-trace.test.mjs`
- earliest capture layer: `tests/contracts/spec-trace.test.mjs`

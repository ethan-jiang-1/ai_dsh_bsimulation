# Proposal: real-entry-evidence

## Why

The `ui` seam has deterministic tests, and they still miss wiring bugs. The
composer entry's label was a constant while the store had the pace
(`2026-11-12-run-settings-entry-label-static`); the client suite mounts with a
fake hooks runtime that says of itself "not React and proves no rendering
fidelity". A test can assert the label function and pass while the entry renders
a constant — that is exactly what happened. The product client is 6 228 lines
(35% of the product) and is not instrumented; its real rendering path has no CI
assertion at all. `docs/evaluation.md` lets such a change claim
`deterministic test` because nothing distinguishes a fixture mount from a real
entry.

## What Changes

- `probes/e2e/dom-replay.mjs` gains a second document: the registered composer
  entry is mounted in real Chrome (real React UMD, real `apply(ctx)`, real
  effects; only `fetch` is stubbed) and its label must match the recorded pace
  (`设置 · 快` / `Settings · Fast`).
- The existing `dom-smoke` CI job (pull_request + dispatch) runs that assertion;
  its comment names the two documents. No new job and no new dependency.
- `docs/evaluation.md` states the rule: a `ui` / `skill` / `protocol` seam may
  claim `deterministic test` only with a real-entry assertion in CI; a fixture
  mount or a text assertion is `accepted-contract consistency`.
- 明确不做：does not add jsdom or a browser test runner; does not instrument the
  client for coverage (separate problem); does not fix the pre-existing `en`
  decision-copy assertion (recorded, not owned); does not touch product code.

## Capabilities

### New Capabilities

- none: the change grades repository evidence; no product capability moves.

### Modified Capabilities

- none: no delta spec; the change is `skip_specs: true`.

## Impact

- Owner files: `probes/e2e/dom-replay.mjs`, `.github/workflows/release-canary.yml`
  (comment), `docs/evaluation.md`.
- Compatibility: the probe keeps its existing decision-document checks and adds a
  `settings` sub-report; `ok` now requires both. Chrome is already required by the
  job.
- Acceptance: setting the entry label back to `props.label` makes the probe exit
  1 with `showsRecordedPace: false`; restoring it passes. Proven locally with the
  shipped bundle mutated, then reverted.

## Decomposition

- source_issue: `2026-11-13-unrun-proof-closeout`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: three independently red behaviors — who may archive, whether a
  checker may pass on empty input, and whether a ui/skill seam carries a real
  entry. Owners and failure modes differ.
- not_split_because: the probe is one file and one CI job; splitting the entry
  assertion from the decision assertion would run Chrome twice for no gain.
- landing_order: `closeout-evidence-gate` → `gate-vacuity` → `real-entry-evidence`

## Change Focus

- primary owner: `probes/e2e/dom-replay.mjs`
- seam: ui
- bounded question: can a `ui` change claim deterministic evidence while no real
  entry rendering is asserted?
- adjacent contracts: `docs/evaluation.md` evidence classes; the `dom-smoke` job;
  `client-parts` (the bundle is the shipped subject).
- evidence seam: `probes/e2e/dom-replay.mjs` + the `dom-smoke` job.
- not in scope: coverage instrumentation of the client; the `en` copy assertion.
- triggered policies: none: tooling change, no policy file.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/e2e/dom-replay.mjs`
- discovery entry: `node probes/e2e/dom-replay.mjs` (and the `dom-smoke` job)
- earliest capture layer: the probe's `settings.checks` in `runtime/e2e/dom/report.json`

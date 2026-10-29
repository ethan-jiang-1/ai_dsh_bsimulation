# Proposal: 2026-10-28-real-dom-gate

## Why

The keyless cockpit tests use a fake React tree; the only real-page probe needs a
built Web client, an existing session, and manual invocation. Phase 2 added a
test-type matrix but no real browser DOM gate. This change adds one that renders
the actual `client.js` decision document in real Chrome, without a model or the
DSH host.

## What Changes

- Add `probes/e2e/dom-replay.mjs`: load the real client factory, render the
  exported `decisionDocument` with ReactDOMServer, inject the real surface CSS,
  and use headless Chrome `--dump-dom`/`--screenshot` to assert `.bsim-doc`,
  `case-fixture`, and `recommendation.conditional_go`.
- Add `pnpm test:page` and a CI `dom-smoke` job (ubuntu + Chrome, no model).
- Add the probe README and tests README entry; record the P3a failure evidence and
  the P3b boundary (real DOM/CSS, not DSH slot/host hydration).
- 明确不做：no DSH host boot, no model/provider, no committed credentials/session
  cache, no full-page claim, and no product behavior change.

## Capabilities

### New Capabilities

- none: test infrastructure only.

### Modified Capabilities

- none: `skip_specs: true`.

## Impact

- Owner files: `probes/e2e/dom-replay.mjs`, `package.json`,
  `.github/workflows/release-canary.yml`, `probes/e2e/README.md`,
  `tests/README.md`.
- Compatibility: none; the fixture uses `tests/fixtures/brief/valid.json`.
- Acceptance: `node probes/e2e/dom-replay.mjs` green with a report and PNG;
  `pnpm test` 645 unchanged; `pnpm verify` 13 gates; CI job runs.

## Decomposition

- source_issue: `2026-10-28-real-dom-gate`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one test-infra delivery; P3a/P3b are candidates for the same gate.
- not_split_because: the script, CI job, report, and docs share one acceptance.
- landing_order: 2026-10-28-real-dom-gate

## Change Focus

- primary owner: repo test infrastructure
- seam: config
- bounded question: can the actual client decision document be rendered and
  asserted in a real browser without DSH, a model, or committed credentials?
- adjacent contracts: `cockpit` document surface; `tests/fixtures/brief/valid.json`
- evidence seam: Chrome DOM + PNG + report; the same `.bsim-doc` class the page uses
- not in scope: DSH host boot, slot registration, model turn, layout/pixel diff
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/e2e/`
- discovery entry: `probes/e2e/README.md` and `pnpm test:page`
- earliest capture layer: the rendered decision document

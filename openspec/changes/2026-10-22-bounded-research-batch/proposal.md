# Proposal: 2026-10-22-bounded-research-batch

## Why

The Lead has an ungoverned `web_fetch`; there is no research plan, human
approval, exact-URL bound, provenance, or H1 freeze. A fetched public page
cannot enter the source ledger with a hash and a review state. `tool-web` has no
URL allowlist and no per-call approval, so the pack must enforce the batch.

## What Changes

- Add `research/RESEARCH_PLAN.md` + `research/plan.json`
  (`draft|approved`; exact URLs, purpose, limits, output handling) and
  `research/RESULTS.md` + `results.json` (URL, retrieved_at, sha256, license,
  freshness, quality, note, source_id).
- Add `bsim research plan|approve|record|accept`; `research_approve` is a human
  decision at `intake`/`framed` (`approve|revise|reject`).
- Extend the host `tools/pre-execute` guard: a v2+ run may `web_fetch` only an
  exact URL from an approved plan, before `reviewed`; `web_search` is denied;
  a restricted source denies all web; a missing plan fails closed.
- The Lead preset is `search: false`; analyst/critic already have no web.
- `record` adds a `url` source as `reference_only`; `accept` sets
  `evidence_ready` only with a `DEC-*` reviewer.
- H0 preview in the intake skill; playbook research section.
- No run-contract bump; the plan/results artifacts carry their own `schema: 1`.
- 明确不做：no second HTTP stack, no second research agent, no mandatory
  research, no per-session byte counter.

## Capabilities

### New Capabilities

- none: `run-protocol` owns approval/freeze; `simulation-basis` owns source
  ingestion/handling.

### Modified Capabilities

- `run-protocol`: the research plan, approval, guard, and freeze.
- `simulation-basis`: research results enter the ledger as reference-only.

## Impact

- Owner files: new `src/lib/research.mjs`, `src/hitl/egress.mjs`,
  `src/index.js`, new `scripts/bsim/commands/research.mjs`, `ledger.mjs`,
  the Lead preset, `research/` templates, intake skill, run manual/NODES,
  playbook/design, tests.
- Compatibility: v2+ runs; a legacy run delegates and cannot use the commands;
  no state migration.
- Acceptance: an unapproved URL/search/post-H1 fetch is denied; a plan without
  approval executes nothing; a result without hash/time fails; a source is
  reference-only until accepted with a DEC.

## Decomposition

- source_issue: `2026-10-22-bounded-public-research`
- change_count: 1
- why_this_many: one acquisition contract from approval through the source
  ledger; the transport stays DSH-owned.
- not_split_because: a plan without a guard is prose; a guard without a plan is
  the current unsafe state; the source ingestion is the output.
- landing_order: 1/1

## Change Focus

- primary owner: `run-protocol` + `simulation-basis`
- seam: gate
- bounded question: can the Lead fetch anything without a human-approved,
  frozen, exact-URL batch?
- adjacent contracts: I2 (source ledger), I3 (H0/H1), DSH `tool-web`.
- evidence seam: `tests/lib/research.test.mjs` and `tests/lib/egress.test.mjs`.
- not in scope: a second HTTP client, DNS/TLS/redirect enforcement, or search.
- triggered policies: none: no policy file applies; this is the research
  acquisition contract.

## Approval

- approver: user (direct instruction)
- date: 2026-10-23
- decision: approved
- conditions: network/security behavior; follow the issue scope and
  `_backlog/methods/issues-to-openspec.md`; no vendor edits.

## Routing

- level: L3
- owner files: `packages/bizsim-pack/src/lib/research.mjs`,
  `packages/bizsim-pack/src/hitl/egress.mjs`,
  `packages/bizsim-pack/scripts/bsim/commands/research.mjs`, the Lead preset,
  `research/` templates, the intake skill, `docs/`.
- single home: `openspec/specs/run-protocol/spec.md` + `simulation-basis`
- discovery entry: `_backlog/issues/2026-10-22-bounded-public-research.md`
- earliest capture layer: a keyless guard test in `tests/lib/research.test.mjs`

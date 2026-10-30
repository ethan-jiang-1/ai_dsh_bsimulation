# Proposal: case-entry-integrity

## Why

The archived `new-simulation-entry` provides the only `POST /bizsim/cases/new` path and opens a case workspace/session, but its current create cleanup can recursively remove the final directory after an `initRun()` error. Because the target-exists check and the later staging/rename are not one ownership operation, concurrent submissions for the same slug can let the failed request delete a winner's completed case. The Client also opens a Lead session without invoking the existing `bsim session <case> --id <session>` verification/link contract or presenting a recovery state when workspace/session setup fails. This follow-up hardens that existing route without creating a second one.

## What Changes

- Add a bounded Decision Review preflight to the current entry: default to `decision_review`, show accepted material/file limits and local-storage/delete handling, reject declared `secret` input before case creation, block web for `restricted`, and require human confirmation to narrow mixed requests.
- Preserve the submitted question, BP, and selected/advanced run depth in the existing Host request; the dependent `bizsim-question-checkpoints` contract owns persistence and H0 status semantics.
- Make case creation concurrency-safe: atomically reserve the target slug, publish one completed case, and clean only this request's owned reservation/staging on failure.
- Use the public DSH `session/created` event and its session header (`id`, `cwd`) to match a Lead session to the newly registered case workspace, then call the existing bsim session-link writer after a readable log proves the cwd; if the header/log is absent or mismatched, leave the case explicitly unlinked and show a recoverable state without polling or creating another case.
- 明确不做：do not add/change the create route path, a second case/session authority, alternate question state, H0/H1/H2 decision rows, run gates, or a third cockpit change.

## Capabilities

### New Capabilities

- none: the existing `cockpit` and `deployment` capabilities own the entry UI and configured case root.

### Modified Capabilities

- `cockpit`: preflight and disclosure at the existing Decision Review entry, plus visible recovery state for case/session handoff.
- `deployment`: the existing new-case route reserves one case identity atomically, forwards the question payload to the protocol contract, and never removes another request's successful directory.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/new-case.mjs`, `routes.mjs`, `client/client.js`, existing bsim session/trace integration, matching cockpit/deployment tests, and `docs/spec-trace.md`.
- Compatibility: preserves the sole `/bizsim/cases/new` route and single state writer. Question/H0 persistence is provided by the prerequisite `bizsim-question-checkpoints` change; this change forwards the payload. Files remain bounded to readable UTF-8 text/Markdown at 1 MiB; PDF/DOCX/OCR are not promised.
- Acceptance: tests prove preflight rejection/narrowing behavior, one winner under same-slug concurrency, loser cleanup isolation, no partial case after init failure, session cwd verification and safe recovery; live E2E links the created case to its Lead session when its session log is available.

## Decomposition

- source_issue: `2026-10-29-new-simulation-entry`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: These are integrity behaviors for one existing form -> Host route -> case -> workspace/Lead session path, with one end-to-end owner and acceptance seam.
- not_split_because: Preflight disclosure, reservation-safe creation, and session-link recovery must be observed as one first-use flow. Protocol question/decision semantics are owned by the dependent change rather than duplicated here.
- landing_order: `bizsim-question-checkpoints` -> `case-entry-integrity` -> `bizsim-candidate-pev`

## Change Focus

- primary owner: existing `cockpit` new-case route and Client entry
- seam: ui
- bounded question: does every accepted entry create at most one complete case and leave it either linked to its own Lead session or in an explicit recoverable state?
- adjacent contracts: `run-protocol` owns question persistence/H0; `bsim` owns all state and session-link writes; `deployment` owns the configured root; DSH owns workspace and session APIs.
- evidence seam: keyless route/concurrency/cleanup/session-link tests plus isolated-home live E2E with a trace-gate pass; narrow/dark screenshot claims remain unrun until observed. The live test must establish when the host emits a readable cwd-bearing session log and exercise the unlinked recovery path if it does not.
- not in scope: parallel create endpoint, changing run phase/checkpoint semantics, alternative case storage, automatic deletion, Host shell modification, or run-protocol PEV behavior.
- triggered policies: `openspec/policies/human-decision-boundaries.md`; `openspec/policies/evidence-and-claims.md`; `openspec/policies/simple-reliable-control.md`.

## Approval

- approver: human: repository owner (session instruction, 2026-10-29)
- date: 2026-10-29
- decision: approved
- conditions: D81 set approval; D83 approves this single-route integrity landing; D84 supplies the question persistence/H0 contract; preserve the archived `new-simulation-entry` behavior and one create route.
- decision_id: D83

## Routing

- class: protected
- single home: `openspec/specs/cockpit/spec.md` + `openspec/specs/deployment/spec.md`
- discovery entry: Start/Cases `新建推演` -> existing `/bizsim/cases/new` -> case workspace/Lead session
- earliest capture layer: preflight before Host case creation; target reservation before `initRun`; link verification after a readable session log proves case cwd

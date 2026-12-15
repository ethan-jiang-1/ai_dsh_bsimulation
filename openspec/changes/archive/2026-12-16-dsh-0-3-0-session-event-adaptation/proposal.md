# Proposal: dsh-0-3-0-session-event-adaptation

## Why

DSH 0.3.0 records a Session working-directory move as `workspace-root/change`; the
`working-directory/change` event is now only legacy log history. This pack's session-log reader, trace gate,
host persisted-binding lookup, and session-link trigger still looked only for the legacy name, so on 0.3.0
logs a bound case looked unbound and trace/link refused sessions that had genuinely entered the case.
The research matrix treated `session/event` signatures as unchanged and missed this event-name change.

## 可观察断言

- 入口: `bsim check --gate trace`, `bsim session`, and the host session link over a 0.3.0 session log that
  records a working-directory move as `workspace-root/change`.
- 看到: the session's committed working directory resolves to the run, the trace gate accepts the bound
  session, and the host links the session to its case; legacy logs with `working-directory/change` remain
  readable.
- 反例: drop `workspace-root/change` from the accepted event set; 0.3.0 session readers report no working
  directory and trace/session tests with the new event go red.

## What Changes

- Accept both `workspace-root/change` (0.3.0 writer) and `working-directory/change` (stored legacy logs) in
  session header/meta summaries, trace working-directory tails, host persisted-binding resolution, and the
  session-link event trigger, through one shared event-type helper.
- Update the trace gate diagnostics to name the new event (and legacy acceptance) and add tests that build
  0.3.0-shaped logs with `workspace-root/change` for the session summary, trace gate, and host link/binding
  paths; keep the legacy-event cases passing.
- Update the trace architecture wording and the `run/gates` spec delta.
- 明确不做：no change to session formats or persistence; no vendor edits; no change to what counts as a valid
  case, owner, or trace provenance beyond the event name.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/gates`: the trace gate binds a Lead session through its last committed working-directory change (`workspace-root/change` on 0.3.0, legacy `working-directory/change` still readable).

## Impact

- Owner files: `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/lib/gates/trace.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/host/session-link.ts`, `docs/architecture/traces-and-feedback.md`, tests under `tests/lib/evidence`, `tests/lib/host`, and `tests/lib/gates`
- Compatibility: stored 0.2.x logs stay readable; 0.3.0 logs now bind and pass trace after the session directory move.
- Acceptance: `pnpm openspec:check`, `pnpm verify --strict-warnings`, and the trace/session/host suites with new-event coverage.

## Decomposition

- source_issue: `2026-12-15-dsh-0-3-0-upgrade-adaptation`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: the implementation-window discovery of the DSH 0.3.0 working-directory event rename changes `run/gates` (a fifth capability), which the two-capability change envelope cannot fold into the pack or host/cockpit changes.
- not_split_because: this change shares the same 0.3.0 vendor pin and closeout window as the other two; it is split only at the OpenSpec capability boundary.
- landing_order: dsh-0-3-0-upgrade-adaptation -> dsh-0-3-0-host-adaptation -> dsh-0-3-0-session-event-adaptation

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/session-log.ts`
- seam: state
- bounded question: How do session readers and the trace/link path accept 0.3.0's `workspace-root/change` without losing legacy-log readability?
- adjacent contracts: `run/gates`, `platform/host-boundary`, `run/evidence`
- evidence seam: `tests/lib/evidence/trace.spec.ts`, `tests/lib/evidence/session-log.spec.ts`, `tests/lib/host/host-workspace.spec.ts`, `tests/lib/host/host-session-link.spec.ts`
- not in scope: session format migration, vendor edits, changing case-owner/provenance rules
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`, `openspec/policies/human-decision-boundaries.md`

## Approval

- approver: human: bowhead
- date: 2026-12-15
- decision: approved
- conditions: explicit user instruction to upgrade the pack to `dsh-v0.3.0-rc.2`; preserve trace provenance and legacy stored-log readability; vendor stays read-only; real gates/tests before archive.
- rejected_impact: R-001, R-007, R-019, R-059

## Routing

- class: protected
- single home: `packages/bizsim-pack/src/lib/session-log.ts`
- discovery entry: `docs/architecture/traces-and-feedback.md` / `packages/bizsim-pack/src/lib/session-log.ts`
- earliest capture layer: session-log/trace unit specs and real host link specs

# Proposal: 2026-10-23-case-workspace-view

> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. The “no cockpit cases home” clause was replaced by D43; the
> case-language and manual derived index survive, and the Cases page still does
> not scan `runs/`. See [STATUS.md](../STATUS.md).

## Why

`bsim list` and `bsim index` exist, but they speak "run": the human table and
`INDEX.md` use `run_id`, the index title is "Runs index", and the question column
was stuck at `(H0 pending)` until the agent-navigation change wrote the H0
question. D32/D33 make **case** the product word and `runs/` a workspace. The
cockpit is one run and never scans a root (D28/C2), so the workspace view is the
CLI/derived-index surface, not a cockpit home.

## What Changes

- `bsim list`'s human table and `INDEX.md` label the directory a **case**; the
  `--json` rows keep `run_id` as the technical carrier.
- `INDEX.md` is titled "Cases (derived)" and says it is non-authoritative and
  manually regenerated; it never becomes a second state.
- The list/index question is the H0 question from `RUN.md` (delivered by
  `2026-10-23-agent-navigation`); before H0 it is `(H0 pending)`.
- The root remains a non-state container: `bsim index` writes only `INDEX.md`,
  `bsim status` writes only inside its case, and a directory without
  `state.json` is not a case.
- Docs and tests use `case-<slug>` examples and case language; legacy names are
  unchanged.
- 明确不做：no cockpit cases home (T-013); no `CASE.md`; no second cover; no
  state field/rename; no migration; no auto-index from `init`/`advance`.

## Capabilities

### New Capabilities

- none.

### Modified Capabilities

- `run-protocol`: the workspace view uses case language, keeps `run_id` in JSON,
  and the manual derived index stays non-authoritative.

## Impact

- Owner files: `scripts/bsim/commands/runs.mjs`, `tests/cli/runs.test.mjs`,
  `docs/design/50-run-state.md`, `docs/guides/61-run-playbook.md`,
  `docs/CONTEXT.md`, `docs/design/10-architecture.md`, `README.md`,
  `openspec/specs/run-protocol/spec.md`, `docs/spec-trace.md`, `docs/decisions.md`.
- Compatibility: human labels change from `run_id` to `case`; `--json` keeps
  `run_id`; `INDEX.md` is regenerated; legacy directories keep their names;
  `bsim status`/`state.json` are unchanged. The cockpit projection/spec/tests
  are unchanged.
- Acceptance: the issue's 验收标准, the keyless suite, `pnpm verify`,
  `pnpm openspec:check`, and a two-case temp workspace.

## Decomposition

- source_issue: `2026-10-23-case-workspace`
- change_count: 1
- why_this_many: the workspace view is one run-protocol/CLI contract. The cover
  is owned by `2026-10-23-agent-navigation`; the cockpit cases home is deferred
  to T-013 and is not a change under this issue.
- not_split_because: splitting the cover from the index would give the same
  derived source two owners; the cockpit home is a new UI capability and a D28
  decision, not this CLI view.
- landing_order: 2 (after `2026-10-23-agent-navigation`; the cover/question is
  already delivered)

## Change Focus

- primary owner: `run-protocol`
- seam: protocol
- bounded question: can a user see every case's question, phase, status, and
  last activity without a "latest" and without a root state file?
- adjacent contracts: `CURRENT.md` cover (A1), cockpit D28/no-root-scan,
  `INDEX.md` as derived data.
- evidence seam: `tests/cli/runs.test.mjs`, `docs/spec-trace.md`, a two-case temp
  workspace.
- not in scope: cockpit cases home (T-013), reopen (T-011), project tree, state
  schema.
- triggered policies: `openspec/policies/evidence-and-claims.md`,
  `openspec/policies/simple-reliable-control.md`.

## Approval

- approver: human: repository owner (session instruction)
- date: 2026-10-23
- decision: approved
- conditions: keep `run_id` in JSON; no cockpit root scan; no `CASE.md`; no
  auto-index; legacy names unchanged; T-013 owns the UI home.

## Routing

- level: L2
- owner files: `runs.mjs`, the run list/index tests, docs, and the run-protocol
  delta.
- single home: `listRuns` is the one enumeration; `INDEX.md` is a rendering.
- discovery entry: `bsim list` / `bsim index`; docs route from `CURRENT`.
- earliest capture layer: `runs.mjs`; test before implementation.

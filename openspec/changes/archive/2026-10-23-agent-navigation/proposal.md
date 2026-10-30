# Proposal: 2026-10-23-agent-navigation

> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. init no longer seeds a pending question that H0 always replaces;
> D84 persists the proposed question and derives H0-pending from explicit
> confirmation. The compass, entry skill, and bounded entry survive. See
> [STATUS.md](../STATUS.md).


## Why

A fresh case starts with 49 files and a 2,322-word entry read: `AGENTS.md`,
`NODES.md`, `state.json`, `frame/GOAL.md`, `RUN_RECORD.md`, `CURRENT.md`,
`RUN.md`. The six Lead skills already carry the phase procedure, but no entry
file names the current one. `CURRENT.md` is machine navigation: it has no
question, no plain-language status, no entry skill, no gate, no FINAL path, and
a static next action that is wrong at `simulated`, after the H1 route, and at
`closed`. `bsim list` has a question column but `RUN.md` is seeded `TBD in H0.`
and no command or skill fills it.

DSH already provides the carriers: `dsh-agent-instructions` injects the
`AGENTS.md` chain and accepts candidate names; `dsh-skill-filesystem` discovers
the Lead's custom skill root; `dsh-tool-skill` renders the catalog and loads a
body on demand. The missing link is routing. D32/D33 made the case the directory
and `case-<slug>` the convention; this change makes the case readable without a
tree scan.

## What Changes

- `CURRENT.md` becomes the case compass and cover: question, phase,
  plain-language status, next action, one entry skill or `none`, next gate, and
  FINAL path; derived by `bsim`, byte-identical on a rerun.
- The entry skill is resolved from phase, status, `review_route`,
  `active_candidate`, and `candidate_disposition`; `simulated` hands off from
  `simulate` to `synthesize`; `reviewed` covers finalize/candidates/stop and
  both return paths; `closed` routes to `deliver` until publish.
- `AGENTS.md` becomes a ≤60-line/≤500-word router; `README.md` becomes the static
  case map; run-wide detail moves to `reference/{PHASES,OWNERS,EVIDENCE,OPERATIONS}.md`;
  `NODES.md`, `method-library.md`, and `question-patterns.md` become root shims.
- The H0 question is written to `RUN.md` `## Decision question`; the compass and
  `bsim list` read it; a fresh case shows `(H0 pending)` until H0.
- The Lead `agent-instructions` row adds `CURRENT.md` to its candidate list;
  the Lead persona and analyst skill read the compass instead of `NODES.md`.
- Skill commands are made runnable (`<run>` arguments), the `simulate` →
  `synthesize` hand-off is explicit, and `synthesize`/`deliver` branch when the
  case is already at a later phase.
- 明确不做：no skill rename; no `MAP.md`/`bsim map`; no schema bump; no change to
  the init phase-artifact set; no `CASE.md`; no cockpit change; no workspace
  labels (B1); no migration of v7 runs.

## Capabilities

### New Capabilities

- none.

### Modified Capabilities

- `run-protocol`: the derived compass, the route-aware entry-skill resolver, and
  the H0 question become observable protocol behavior; the v7 gate is unchanged.

## Impact

- Owner files: `workspace/AGENTS.md`, `workspace/README.md`,
  `workspace/reference/**`, `workspace/NODES.md`, `workspace/method-library.md`,
  `workspace/question-patterns.md`, `workspace/templates/run/{README,RUN}.md`,
  `src/lib/navigation.mjs` (new), `src/lib/decisions.mjs` (new),
  `src/lib/state.mjs`, `src/lib/manual.mjs`, `scripts/bsim/commands/runs.mjs`,
  `presets/lead/agent.cordis.yml`, `presets/lead/skills/*/SKILL.md`,
  `presets/analyst/**`, `checks/gates/workspace.mjs`, tests, docs,
  `openspec/specs/run-protocol/spec.md`, `docs/spec-trace.md`.
- Compatibility: v7 runs keep their copied manual and the old structure gate;
  no migration. New runs get the reference files and root shims; the v7 gate
  still resolves the root files. Manual drift remains informative, not a
  failure. The cockpit projection is unchanged.
- Acceptance: the `run-protocol` delta scenarios, the issue's 验收标准, the
  keyless suite (281 + new), `pnpm verify`, `pnpm openspec:check`, and a
  fresh-agent probe recorded as controlled observation.

## Decomposition

- source_issue: `2026-10-23-agent-friendly-run-bundle`
- change_count: 2
- why_this_many: this change is a zero-schema read-path/manual change; the
  dependent `2026-10-23-on-demand-artifacts` changes `init`, the structure and
  frame gates, and `run_schema_version` to v8.
- not_split_because: one change would couple a reversible routing/manual edit
  with init/gate/schema behavior; this change can land, be probed, and be
  reverted independently. The split is the schema/gate boundary, not a file or
  layer boundary.
- landing_order: 1 of 2; `2026-10-23-case-workspace-view` may land after this
  change and is independent of the on-demand change.

## Change Focus

- primary owner: `run-protocol`
- seam: protocol
- bounded question: can an agent enter a case from `CURRENT.md` and one skill,
  without reading `NODES.md`, `state.json`, or scanning the tree?
- adjacent contracts: `dsh-agent-instructions` candidate names and budget;
  `dsh-skill-filesystem`/`dsh-tool-skill` catalog; the v7 structure gate.
- evidence seam: `tests/lib/navigation.test.mjs`, `tests/lib/state.test.mjs`,
  `tests/contracts/doc-contract.test.mjs`, the workspace gate, and a fresh-agent
  probe.
- not in scope: on-demand init, v8, `bsim list` labels, cockpit cases home,
  skill rename, generated map, migration.
- triggered policies: `openspec/policies/evidence-and-claims.md`,
  `openspec/policies/simple-reliable-control.md`.

## Approval

- approver: human: repository owner (session instruction)
- date: 2026-10-23
- decision: approved
- conditions: keep the six skill names; no generated `MAP.md`; cockpit cases
  home deferred to T-013; A2 is the only v8 bump; no vendor edits; v7 runs keep
  the old gate.

## Routing

- level: L2
- owner files: as listed under Impact; one change owns the read path.
- single home: `CURRENT.md` is the compass/cover; `reference/` owns run-wide
  detail; `src/lib/navigation.mjs` owns the resolver.
- discovery entry: `AGENTS.md` router + injected `CURRENT.md`.
- earliest capture layer: `src/lib/navigation.mjs`; tests before implementation.

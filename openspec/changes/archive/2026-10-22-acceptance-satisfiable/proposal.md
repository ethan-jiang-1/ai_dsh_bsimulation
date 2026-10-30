# Proposal: acceptance-satisfiable

> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. This record placed FINAL only at `validated`/`closed`; current
> `decision-brief` allows it from `reviewed` once H2 exists. The final-gate
> disposition rule survives. See [STATUS.md](../STATUS.md).

## Why

Two normative requirements contradict each other, so the documented terminal
step cannot run: `bsim advance --to closed` requires FINAL (the `final` gate)
while the `structure` gate rejects FINAL in any non-`closed` phase. Both gates
run before the phase switch, so every compliant run deadlocks and the only escape
is hand-editing `state.json`, which the protocol forbids.

The same acceptance seam has three more honesty defects, all verified on a fresh
run: `bsim check` defaults to one gate and prints `PASS`; `--gate all` checks
three of eight; the run template ships a populated `B-001`/`D-001` row so the
basis and assessment gates pass on an untouched scaffold. Separately, the PEV
gate selects the newest iteration by lexicographic sort and accepts a PEV-A lane
for a `decision_review` that has no PEV-C.

## What Changes

- `decision-brief`: FINAL may exist at `validated` (after H2) and `closed`; it
  SHALL NOT exist earlier. The final gate requires a `candidate_disposition` row.
- `run-protocol`: a run that satisfies its assigned gates must complete the
  transition (positive scenario); `bsim check` requires `--gate`, and
  `all`/`full` mean every gate; the PEV gate reads numeric iterations and
  requires a candidate lane for a `decision_review` at `candidates`.
- The run template stops shipping populated placeholder rows; the gates reject
  rows with no source.
- 明确不做：no new gate id, no change to the phase graph, no client work, no
  change to `bsim publish`.

## Capabilities

### New Capabilities

### Modified Capabilities

- `run-protocol`: the advance gate contract, the check surface, and the PEV gate.
- `decision-brief`: when FINAL may exist and what the final gate requires.

## Impact

- Owner files: `src/lib/gates/{structure,final,basis,assessment,pev}.mjs`,
  `src/lib/check.mjs`, `scripts/bsim/commands/check.mjs`,
  `workspace/templates/run/{basis/BASIS.md,assessment/DECISIONS.md}`.
- Compatibility: `--gate full` stays as an alias of `all`; existing runs keep
  their state.
- Acceptance: a blank run is red on every gate; one CLI sequence reaches
  `closed`; a `decision_review` without PEV-C cannot reach `validated`.

## Decomposition

- source_issue: `2026-10-22-close-path-impossible`,
  `2026-10-22-gates-green-without-evidence`, `2026-10-22-pev-iteration-order`
- change_count: 1
- why_this_many: one acceptance seam — the gates must be honest and satisfiable.
  The close rule, the check surface, the placeholder rule, and the PEV lane rule
  all land in `run-protocol`; only FINAL timing needs `decision-brief`. Splitting
  them would let the repo ship a satisfiable close with dishonest gates.
- not_split_because: the positive close scenario is the proof that the gate
  table is coherent; separating it from the gate fixes would leave the proof
  testing a different table.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/check.mjs` + `src/lib/gates/*`
- seam: gate
- bounded question: can a compliant run complete, and does every gate report the
  truth it claims?
- adjacent contracts: `docs/design/50-run-state.md`, `workspace/AGENTS.md`,
  `workspace/NODES.md`, `presets/lead/skills/deliver/SKILL.md`
- evidence seam: `tests/cli/lifecycle.test.mjs` (one sequence),
  `tests/lib/gates.test.mjs` (blank run red, aliases),
  `tests/lib/run.test.mjs` (templates red, PEV order)
- not in scope: trace provenance, state-write concurrency, openspec automation
- triggered policies: evidence-and-claims (report only what ran),
  simple-reliable-control (one table, fail closed)

## Approval

- approver: pending (operator)
- date: 2026-10-22
- decision: approved
- conditions: the close sequence must be proven by a test that fails when either
  gate is removed; no run data is hand-edited to satisfy it.

## Routing

- level: L2
- owner files: gate modules, check dispatcher, run templates
- single home: `src/lib/check.mjs` for gate identity and phase membership
- discovery entry: `AGENTS.md` → `docs/00-index.md` →
  `docs/design/50-run-state.md`
- earliest capture layer: a failing gate test before the code change

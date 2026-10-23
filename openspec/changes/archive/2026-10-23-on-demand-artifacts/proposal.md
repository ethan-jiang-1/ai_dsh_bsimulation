# Proposal: 2026-10-23-on-demand-artifacts

## Why

A fresh `bsim init` copies 49 files: 44 template files plus four manuals and the
CLI. Thirteen later-phase **real** artifacts are blank at intake: the Basis set,
the assessment set, the scenario set, the panel rubric/brief, and the optional
research files. The `structure` gate then requires the union of every phase, so
presence is the only gate-visible fact. `NODES.md` already says presence is
necessary, not sufficient; the tree contradicts it. C2 recorded the pre-filled
bundle as a P2 finding.

The agent-navigation change made the read path real but left the artifact
lifecycle for this change. The machine-state writer, the content gates, and the
v7 gate are stable; this is the schema/gate boundary.

## What Changes

- Change `RUN_SCHEMA_VERSION` to **8**.
- `bsim init` stops copying the 13 later-phase real artifacts. It keeps L0,
  `frame/GOAL.md` (the H0 placeholder), the run-wide ledgers
  (`decisions/DECISIONS.md`, `human/FEEDBACK.md`, `logs/checks.md`,
  `journal.md`), and the scaffolds (`*.template.md`, `*.template.json`,
  `.example.json`). The Basis seed is removed; the `basis` skill creates the
  ledger and `SRC-1`.
- `advance` does not fabricate an artifact; the agent writes the phase output
  from the skill. `init`/`advance` keep the atomic state write.
- `structure` becomes phase-aware for v8: it requires the real outputs for the
  **current** phase, with run-type exceptions, and still runs its state/record/
  freeze/FINAL checks. v7 keeps the old 19-file list byte-for-byte.
- The v8 `frame` gate rejects a missing/pending `RUN.md` decision question.
- Test fixtures stop assuming the 49-file tree; `writeFrame`/`writePanel`/v8
  cockpit/lifecycle fixtures create what the gates need.
- 明确不做：no migration of v7 runs; no new phase; no second writer; no
  template rename beyond the removal; no new work/red-team gate; no cockpit
  change.

## Capabilities

### New Capabilities

- none.

### Modified Capabilities

- `run-protocol`: the v8 initialization set and the phase-aware structure gate.

## Impact

- Owner files: `src/lib/init.mjs`, `src/lib/gates/structure.mjs`,
  `src/lib/gates/frame.mjs`, `src/lib/state.mjs` (`RUN_SCHEMA_VERSION`),
  `src/lib/navigation.mjs` (required-set helper), `workspace/templates/run/**`,
  `checks/gates/workspace.mjs`, `tests/helpers/run.mjs`, `tests/lib/run.test.mjs`,
  lifecycle/cockpit/run-record/list tests, docs, `openspec/specs/run-protocol`,
  `docs/spec-trace.md`, `docs/decisions.md`.
- Compatibility: v8 new runs; v7 runs (including A1-era runs) keep the old
  19-file structure gate and the old frame/record behavior; no migration. The
  cockpit reads the same known files; it degrades when an optional artifact is
  absent.
- Acceptance: the issue's 验收标准, the v8/v7 matrix, the keyless suite,
  `pnpm verify`, `pnpm openspec:check`, and a content gate on a hollow file.

## Decomposition

- source_issue: `2026-10-23-agent-friendly-run-bundle`
- change_count: 2
- why_this_many: this is the dependent change after the zero-schema
  `2026-10-23-agent-navigation`; it changes `init`, the structure/frame gates,
  and the run schema.
- not_split_because: the read path and the artifact lifecycle are different
  contracts; the navigation change can land and be verified without changing the
  init set. The split is the schema/gate boundary, not a file list.
- landing_order: 2 of 2 (after `2026-10-23-agent-navigation`); the
  case-workspace view is independent after A1.

## Change Focus

- primary owner: `run-protocol`
- seam: state | gate
- bounded question: can a v8 case start without later-phase artifacts and still
  fail every content gate, while a v7 case keeps its old gate?
- adjacent contracts: the content gates (`basis`, `assessment`, `scenario`,
  `panel`, `pev`, `plan`, `final`), the cockpit's known-file reads, and the
  test fixtures.
- evidence seam: `tests/lib/run.test.mjs`, lifecycle/cockpit/list tests, a
  fresh v8 file-set snapshot, and a v7 compatibility fixture.
- not in scope: migration, new phase, new writer, new work gate, UI.
- triggered policies: `openspec/policies/evidence-and-claims.md`,
  `openspec/policies/simple-reliable-control.md`.

## Approval

- approver: human: repository owner (session instruction)
- date: 2026-10-23
- decision: approved
- conditions: v8 only; v7 unchanged; no gate weakening; no migration; keep the
  run-wide ledgers; no new content requirement for `work/`.

## Routing

- level: L2
- owner files: `init.mjs`, `structure.mjs`, `frame.mjs`, the version, templates,
  fixtures, docs, and the run-protocol delta.
- single home: `init` owns the initial set; `structure` owns the required set;
  the content gates own content.
- discovery entry: `bsim check --gate structure` / `bsim advance`.
- earliest capture layer: `src/lib/init.mjs` and `src/lib/gates/structure.mjs`.

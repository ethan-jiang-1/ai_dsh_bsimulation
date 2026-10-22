---
topic: bizsim-harness-gap
intent: resolved forks, dependency spine, and landing order for the promoted issues
---

# Sequencing — from gaps to issues to changes

> Status: research (non-authoritative), 2026-10-23; landed 2026-10-23, retained
> as history. Companion to the
> [program README](README.md). The eleven candidates were promoted to
> `_backlog/issues/` on 2026-10-23; this note records the order and the
> decisions that fix it. It is not a change or an authorization.

## 1. Resolved forks

The four questions the program left open are now decided from the current
contracts, the live runs, and the DSH carrier rules. There is no open
“which order” question left.

| Fork | Decision | Evidence | Rejected |
|---|---|---|---|
| First technical issue | `2026-10-22-run-identity-and-index` (I1) | It is the only promoted issue that adds a capability without changing an existing contract; it also introduces `run_schema_version`, which the legacy policy needs | Start with the source ledger: higher semantic value but a bigger first contract change and no version field for old runs |
| New capabilities | Create `assessment`, `candidate-plan`, and `cockpit`; keep research in `run-protocol` + `simulation-basis` | `run-protocol` owns phases/state/HITL, not D-ID or plan content; `scenario-model` owns the scenario model, not the candidate plan; `decision-brief` owns the terminal artifact; one owner per contract keeps the spec trace 1:1 | Fold into `run-protocol`/`scenario-model`: fewer specs, but multi-contract specs and ambiguous gate ownership |
| Product scope | **A — brief only; flat runs**; advisory, execution/retro, and non-BP are explicit non-goals with triggers | The current README and archived blueprint define BP → brief; the old `execution_retro` was reserved, never used; T-006 already covers the project baseline; no real consumer | B/C/D: a second output class or lifecycle without a user; a reserved enum is not evidence |
| Legacy runs | Version-gated: a run without `run_schema_version` is `legacy`; new gates are not evaluated and never report PASS; old gates still run; no migration engine | `runs/sample-2` is a live human adjudication; `runs/sample-1` is closed; silently passing or migrating would falsify history | Migrate/close all runs: rewrites evidence and contaminates the human decision |

## 2. The dependency spine

```text
I0a scope decision ─┐
I0b baseline decision ─┴─ I1 run record/version ── I2 source ledger ── I3 frame/authorize/review
                                                         │                    │
                                                         │                    ├── I4 iteration binding ── I5 D-ID/FINAL ── I10 cockpit
                                                         │                    │            │
                                                         └── I9 bounded research ┘            └── I8 failure/rerun
I6 calculator ── I7 candidate minimum (also needs I4)
```

The four couplings that force this order:

1. `basis_digest` composition changes in I2, is authorized in I3, and is bound by
   assessment/candidate evidence in I4. I2 must precede I3; I3 must precede I4.
2. “Settled” is a D-ID status introduced in I5. I2 only resolves source ids;
   the `evidence_ready` rule for settled claims belongs to I5.
3. Decision options are one vocabulary: I3 owns H0/H1/H2 route/authorize
   options; I4 owns candidate selection/disposition; I7’s plan level is not a
   decision. Do not define a fourth enum.
4. Rerun needs `iteration` to mean something. I4 binds artifacts to the
   iteration; I8 increments and archives. I4 must precede I8.

## 3. Landing order

| # | Issue | Capability | Changes | DSH carrier | Depends on | Schema |
|---|---|---|---|---|---|---|
| I0a | [`2026-10-22-product-scope-decision`](../../../issues/2026-10-22-product-scope-decision.md) | docs/decisions + triggers | 0 | decision record | — | — |
| I0b | [`2026-10-22-project-baseline-decision`](../../../issues/2026-10-22-project-baseline-decision.md) | docs/decisions + triggers | 0 | decision record | — | — |
| I1 | [`2026-10-22-run-identity-and-index`](../../../issues/2026-10-22-run-identity-and-index.md) | `run-protocol` | 1 | `bsim` + `state.json` | I0b | v1 |
| I2 | [`2026-10-22-source-ledger-and-handling`](../../../issues/2026-10-22-source-ledger-and-handling.md) | `simulation-basis` | 1 | `sources.json` + gate + preset + host guard | I1 | v2 |
| I3 | [`2026-10-22-h0-h1-decision-frame`](../../../issues/2026-10-22-h0-h1-decision-frame.md) | `run-protocol` + `simulation-basis` | 2 | `ask_user_question` + decisions | I2 | v3 |
| I4 | [`2026-10-22-artifact-iteration-binding`](../../../issues/2026-10-22-artifact-iteration-binding.md) | `run-protocol` | 1 | templates/gates + session log | I3 | v4 |
| I5 | [`2026-10-22-did-acceptance-and-final-provenance`](../../../issues/2026-10-22-did-acceptance-and-final-provenance.md) | `assessment` + `decision-brief` | 1 | `present` + session log | I2,I3,I4 | v5 |
| I6 | [`2026-10-22-deterministic-calculator`](../../../issues/2026-10-22-deterministic-calculator.md) | `scenario-model` | 1 | `calc.mjs` + gate + skill | — | v6 |
| I7 | [`2026-10-22-candidate-plan-minimum`](../../../issues/2026-10-22-candidate-plan-minimum.md) | `candidate-plan` + `run-protocol` delta | 1 | skill + gate | I4,I6 | v7 |
| I8 | [`2026-10-22-failure-and-rerun-surface`](../../../issues/2026-10-22-failure-and-rerun-surface.md) | `run-protocol` | 1 | `bsim` + playbook | I4 | no bump |
| I9 | [`2026-10-22-bounded-public-research`](../../../issues/2026-10-22-bounded-public-research.md) | `run-protocol` + `simulation-basis` delta | 1 | `tools/pre-execute` guard + `tool-web` preset | I2,I3 | no bump |
| I10 | [`2026-10-22-client-cockpit`](../../../issues/2026-10-22-client-cockpit.md) (existing) | `cockpit` | 1 | host service + client slot | I5 | no bump |

The order is a single chain, not a set of parallel tracks. The only work that
may run in parallel is I6 (calculator) with the I2–I5 chain, because it shares no
gate or digest. I9 and I10 are deliberately last; I9 carries network/security
risk, I10 should not chase a moving run contract.

## 4. Schema and legacy policy

- `run_schema_version` is introduced by I1 and increments only when a change
  makes an artifact or gate required for new runs: I2→2, I3→3, I4→4, I5→5,
  I6→6, I7→7. I8/I9/I10 add commands, optional artifacts, or read-only surfaces
  and do not bump it.
- A run without `run_schema_version` is `legacy`. A new gate declares
  `min_schema`; the gate is not evaluated for a run below it and is reported as
  `legacy: skipped <gate> (requires vN)`, never PASS. The old gates still run.
- `bsim advance` uses the gate set applicable to the run’s version. A legacy run
  can finish under its original contract; it cannot claim the new one.
- `bsim list` prints the version and marks legacy runs. A new question on an old
  run is a new run; do not edit `state.json` to raise the version.
- `runs/sample-2` keeps its human adjudication. `runs/sample-1` is closed and
  stays closed. `runs/acme-ai-cost` remains reviewed under its version.
- No migration engine. If a run must adopt the new contract, start a new run and
  copy the BP; the old bundle remains evidence.

## 5. DSH carriers

Only three of the eleven need a new DSH host/client carrier:

| Carrier | Issue | Mechanism |
|---|---|---|
| Preset tool face | I2/I9 | remove `tool-web` from analyst/critic; keep it on Lead with `fetchTimeoutMs`/`fetchMaxOutputChars`; the guard covers the batch |
| Host event | I2/I9 | `ctx.on('tools/pre-execute')` in `packages/bizsim-pack/src/index.js`; deny with a reason; `ctx.tools.guard()` is monotonic |
| Client slot | I10 | host read-only projection + one client tab; no second state file |

Everything else is the pack’s product surface: templates, `bsim` gates/commands,
skills, and the run bundle. Do not turn every gate into a host plugin. The public
DSH docs and the pinned vendor source agree on this carrier split; the vendor is
the authority when they differ.

## 6. Definition of ready / done

A card is ready when: the problem is observable in current code; one owner
capability is named; the change map is finite; acceptance has a negative test;
the carrier is named; no second authority is created. A gap is closed when the
negative test fails the old behavior, the gate passes the new fixture, the
skill/template that produces the artifact is updated, and the change is
archived. A doc-only change does not close a behavior gap.

## 7. Deliberately not done

The not-copy list in the [inventory](inventory.md) §8 stands: no 10-node graph,
no 7-column gate log/operation ids, no full knowledge library, no multi-tenant
project runtime, no 15-field FINAL metadata, no 17 playbooks, no error-code
registry. The aim is fewer carriers with stronger gates, not feature parity.

## 8. Risks and detectors

| Risk | Detector | Mitigation |
|---|---|---|
| A second state/authority | a new file that `bsim` or a client mutates | one writer: `state.json`; records/indexes are write-once or derived |
| Digest churn | a second digest field appears | one `basis_digest`; frame binding is an id reference, not a second digest |
| Gate sprawl | `--gate all` grows without a negative test | every gate ships a negative test and a named owner |
| Capability blur | a new behavior has no spec owner | `docs/spec-trace.md` must map 1:1 |
| Legacy confusion | an old run reports PASS on a new gate | `legacy: skipped` is never PASS; `bsim list` marks the version |
| Skill drift | the gate fails the current template | the change updates the skill in the same landing |
| Research egress | a fetch outside the approved plan | `tools/pre-execute` allowlist; exact URL; restricted sources deny all web |
| UI churn | the cockpit reads a moving artifact | I10 follows I5; the projection is read-only |

## 9. Promotion record

On 2026-10-23 the eleven candidates were promoted with `git mv` to
`_backlog/issues/`; the research banner was removed and each card now carries the
settled decisions, the planned change, and the dependency position. The
`candidates/` directory is gone; there is no second copy. The cards are
`已完备` and `毕业门: 未过` until their change exists; the two decision cards are
`已过` and closed (`已结`) because they have no change. The closed cards stay in
`_backlog/issues` while the program is active; the program and its cards archive
together at the end.

## See also

- [Program README](README.md)
- [Inventory](inventory.md)
- [Project goals](project-goals.md)
- [Borrowings](borrowings.md)
- [Issue → OpenSpec method](../../../../methods/issues-to-openspec.md)
- [Landing plan](landing-plan.md)

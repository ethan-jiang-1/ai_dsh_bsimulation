# Second-pass audit — after the acceptance and flow fixes

- date: 2026-10-22 (Asia/Shanghai)
- kind: **review snapshot**, not authority; verify before quoting
- supersedes: [first audit](../2026-10-22-repo-hygiene-audit/2026-10-22-repo-hygiene-audit.md)
  (archived; its completion claims are history, not current state)
- superseded on grades by: [A review](../2026-10-22-a-review/2026-10-22-a-review.md)
- scope: everything outside `vendor/`, `runs/`, `runtime/`

## What was actually run

| Check | Result |
|---|---|
| `pnpm verify` | PASS, 9 gates |
| `pnpm test` | PASS, 98 tests |
| `pnpm openspec:check` | PASS (validate --all --strict + change/card shape) |
| `openspec validate --all --strict` | 6/6 specs |
| `bsim check` on the three live bundles | sample-1 `structure` red (historical null digest); sample-2 `assessment` red (untouched D-001); acme `pev` red |
| `probes/e2e/session.mjs` | two green runs; completed turn visible, screenshot `runtime/e2e/turn.png` |
| Markdown link sweep (150 files) | 0 broken |
| `node checks/audit/backlog.mjs` | 5 live cards, 3 active triggers, 0 in-flight changes |

## Scorecard

| Dimension | First pass | Now | What moved |
|---|---|---|---|
| 1 docs / progressive disclosure | C+ | **B** | precedence sentence; 15 live docs gained a `See also`; index maps probes; evaluation has owners |
| 2 code / test layering | C | **B−** | close path, honest gate selection, PEV order/lane, one state write path, status enum, run lock |
| 3 docs / execution / acceptance | C− | **B−** | L4 marked historical; positive close scenario added; doc↔code tables pinned by tests |
| 4 context rot / drift | D+ | **C+** | authority contradiction fixed; `source_issue` ids resolve (typed archive); stale audit archived; one precedence rule |
| 5 test assets | C− | **B−** | 62 → 98; `tests/helpers`, `tests/cli/`; exit-code assertions; concurrency and shape negatives |
| 6 feedback channels | C | **B** | session provenance, symptom block, `--json`, one-command page turn |
| 7 backlog → openspec flow | C | **B−** | `validate` + shape gate, scaffolder, backlog report, typed archive, status enums |

## Landed this session

- `2026-10-22-acceptance-satisfiable` (OpenSpec change, archived): FINAL gated on
  the H2 row; a compliant run reaches `closed`; `check` requires `--gate`;
  `all`/`full` mean every gate; blank templates red; PEV numeric order and the
  candidate lane.
- Trace: `check --gate trace` compares `session.cwd`; `bsim trace` shows tool
  errors, retries, aborts, permissions; `--json`.
- Writes: one `mutateState` path (advance included), cross-process run lock,
  DEC ids from the ledger, agreed flag validation.
- Flow: `checks/gates/openspec.mjs`, `pnpm openspec:check`, `pnpm openspec:new`,
  `pnpm backlog:status`, typed `_archive/{issues,bugs,research}`.
- Feedback: `probes/e2e/session.mjs` (start GUI + Chrome, drive a turn, wait for
  completion, screenshot), which caught two real environment failures on its
  first runs.

## Remaining, with owners

- ~~Acceptance table refactor~~ — landed 2026-10-22: four capabilities gained a
  success scenario (`2026-10-22-positive-acceptance-scenarios`), `PHASE_GATES` is
  one table with an `all`/`long` split, and a doc↔code test pins the matrix.
- ~~Requirement traceability~~ — landed 2026-10-22: `docs/spec-trace.md` maps
  every requirement to a named test or a human-review reason, and
  `tests/contracts/spec-trace.test.mjs` fails on a missing or stale row.
- ~~Flow remainder~~ — landed 2026-10-22: the CLI is pinned (D13), cards have pool
  enums, `pnpm backlog:move` performs the transition and the typed archive, and
  `pnpm backlog:status` reports cards and triggers (issue archived).
- ~~Doc drift~~ — landed 2026-10-22: `tests/contracts/doc-contract.test.mjs` pins
  the gate list, the advance matrix, the candidate lane, the FINAL sections, and
  a non-3080 port in every documented server command.
- **L4** — no fresh end-to-end BP run under the current gates; `sample-1` is
  historical and fails `structure`. Deferred by trigger T-004, not by silence.
- **E2E replay** — deferred by trigger T-005; one completed-turn screenshot is
  frozen at `snapshots/visual/e2e-turn.png`.
- **Panel/PEV independence** — a process claim, not testable keylessly; still a
  human review.

## Do not regress

One state writer, digest freeze, fail-closed HITL, evidence classes, the
`pnpm verify` / `bsim check` split, and the rule that a gate must be able to go
red (every repo gate now has a negative test).

## How to re-check

```sh
pnpm verify && pnpm test && pnpm openspec:check
node checks/audit/backlog.mjs
node probes/e2e/session.mjs --out runtime/e2e/turn.png
```

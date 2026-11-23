# Proposal: adversarial-fs-matrix

## Why

The case-domain AST linter (1/3) and shared operation skeletons (2/3) hardened runtime boundaries and deleted per-caller duplication, yet end-to-end suites still tested individual bugs one at a time. Without a standing, auto-enumerating chaos matrix across registered CLI commands (`cli.mjs#COMMANDS`), run gates (`check.mjs#GATES`), cockpit read routes (`cockpit/routes.mjs`), and sibling command pairs, any newly added command, gate, or route could regress into ambient defaults, symlink following, uncaught crashes, or asymmetric sibling rejections without triggering an automated test failure.

Card: [`2026-11-23-domain-linter-and-chaos-matrix`](../../../_backlog/issues/2026-11-23-domain-linter-and-chaos-matrix.md).

## 可观察断言

- 入口: `pnpm test`, `pnpm test:mutants`, and the registered `bsim` CLI commands and run gates.
- 看到: every command registered in `COMMANDS` and every gate in `GATES` plus read-only cockpit routes are automatically exercised against the shared adversarial filesystem corpus (symlinks, out-of-bounds paths, corrupted JSON, dir/file collisions, ambient env canaries), with sibling pairs showing symmetric refusal matrices, external/ambient canaries staying byte-identical, and new wiring mutants `KILLED`.
- 反例: dropping a symlink or out-of-bounds guard on any sibling command, adding a command to `COMMANDS` without target validation, or breaking cockpit/gate fail-closed handling fails the matrix suites or `pnpm test:mutants`.

## What Changes

- Shared adversarial-world builder in `tests/helpers/` (`skip_specs: true`; zero edits to `packages/bizsim-pack/src/`): builds reusable 7-point symlink placements, outside canary files with byte-hash snapshots, ambient `DSH_HOME`/`BSIM_WORKSPACE` canaries, truncated/`null`/non-object JSON corruptions, and dir/file collision fixtures.
- Auto-enumerating CLI chaos and sibling-symmetry e2e matrix suite in `tests/cli/`: imports `COMMANDS` dynamically so new CLI commands are covered automatically without manual registration, exercises hostile inputs + ambient env canaries across commands, asserts byte-identical outside/`DSH_HOME` canaries and zero unintended side effects, and checks symmetric refusal behavior across sibling command families (`archive`/`restore`/`purge`, `adopt`/`migrate-case`/`import`, `export`/`pack --out`, `clean`/`uninstall`).
- Auto-enumerating in-process gate & cockpit adversarial spec matrix suite in `tests/lib/gates/`: imports `GATES` (`check.mjs`) and read-only cockpit routes/projections dynamically, feeds the same symlink/corrupt/out-of-bounds corpus, and asserts structured fail-closed errors instead of unhandled exceptions or silent success.
- `tests/helpers/README.md`, `tests/lib/README.md`, `checks/test/suite-census.json`, `checks/mutants/run.mjs`: register the new suites/helper and add wiring mutants exercising the chaos matrix.
- 明确不做：modifying `packages/bizsim-pack/src/` or `packages/bizsim-pack/scripts/` (`skip_specs: true` contract — any runtime defect discovered is recorded as an independent `BUG-*` card via `_backlog/methods/bug-fix.md`), adding `ReadResult` / `strictNullChecks` ratchets (Issue 2), or inventing new `package.json` verification gates.

## Capabilities

### New Capabilities

- none: `skip_specs: true` test-and-mutant-only change delivering permanent verification against existing contracts.

### Modified Capabilities

- none: `skip_specs: true` — runtime specifications already merged in 1/3 and 2/3.

## Impact

- Owner files: new shared adversarial helper under `tests/helpers/`, new CLI chaos e2e matrix under `tests/cli/`, new gate/cockpit adversarial spec matrix under `tests/lib/gates/`, `tests/helpers/README.md`, `tests/lib/README.md`, `checks/mutants/run.mjs`, `checks/test/suite-census.json`.
- Compatibility: zero runtime code or spec changes (`skip_specs: true`); strictly additive test suites and wiring mutants.
- Acceptance: AC4, AC5, and AC6/AC7 completion for `2026-11-23-domain-linter-and-chaos-matrix`.

## Decomposition

- source_issue: `2026-11-23-domain-linter-and-chaos-matrix`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: Change 1/3 established the TS-AST domain linter and contained I/O; Change 2/3 unified sibling case operations into `case-ops.mjs` skeletons and destructive command declarations; Change 3/3 (`skip_specs: true`) adds the auto-enumerating CLI/gate/cockpit adversarial matrix and wiring mutants purely inside `tests/**` and `checks/mutants/`.
- not_split_because: The CLI chaos sweep, sibling differential checks, and in-process gate/cockpit matrix share one adversarial-world builder and one test-surface contract; splitting them would duplicate the hostile fixtures.
- landing_order: `case-io-domain-linter` (1/3) -> `case-operation-skeletons` (2/3) -> `adversarial-fs-matrix` (3/3)

## Change Focus

- primary owner: `checks/mutants/run.mjs` (plus new adversarial test helper under `tests/helpers/` and matrix suites under `tests/cli/` and `tests/lib/gates/`)
- seam: gate
- bounded question: Does auto-enumerating every registered CLI command, run gate, and cockpit read route against one shared hostile filesystem/input corpus preserve canary byte integrity and symmetric sibling refusals without hardcoding command lists in tests?
- adjacent contracts: `packages/bizsim-pack/scripts/bsim/cli.mjs`, `packages/bizsim-pack/src/lib/check.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `_backlog/methods/bug-fix.md`.
- evidence seam: `pnpm test`, `pnpm test:mutants`, `pnpm verify`.
- not in scope: runtime edits in `packages/bizsim-pack/src/`, Issue 2 (`ReadResult` / `strictNullChecks`), browser/LLM probes.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tests/` + `checks/mutants/run.mjs`
- discovery entry: `pnpm test` (`pnpm test:spec` / `pnpm test:e2e`) and `pnpm test:mutants`
- earliest capture layer: `pnpm test` in-process spec and spawned CLI chaos matrices

# Proposal: case-operation-skeletons

## Why

Sibling case operations (`archive`, `restore`, `adopt`, `migrate-case`, `import`, `pack`, `export`) still hand-assemble path containment, symlink checks, staging/rollback, and identity stripping independently. This caused asymmetric defects (`BUG-215..225` — fixing `export` without `pack`, `archive` without `restore`, or `migrate-case` without `import`) and left line-level `no-raw-case-fs` exemptions across those callers. Meanwhile destructive CLI commands (`clean`, `uninstall`, `archive`, `restore`, `purge`) do not declare `destructive: true` in their command definitions, and `_backlog/methods/bug-fix.md` lacks a surface-triggered adversarial check prompt for diagnosis/review.

Card: [`2026-11-23-domain-linter-and-chaos-matrix`](../../../_backlog/issues/2026-11-23-domain-linter-and-chaos-matrix.md).

## 可观察断言

- 入口: `bsim archive`, `bsim restore`, `bsim adopt`, `bsim migrate-case`, `bsim import`, `bsim export`, `bsim pack --out`, `bsim clean`, `bsim uninstall`, and `bsim purge`.
- 看到: all five case-move commands share `withCaseMove`, both external-output commands (`pack --out`, `export`) share `withExternalCaseOutput` (refusing inside-case, symlinked leaf, and symlinked target parent before writing), `import` and `migrate-case` share `transferCaseIdentity`, and all five destructive CLI commands declare `destructive: true` and fail closed when their explicit target is omitted even with `DSH_HOME`/`BSIM_WORKSPACE` set.
- 反例: passing a symlinked workspace/runs parent to `bsim adopt`, a symlinked parent directory to `bsim pack --out` or `bsim export --out`, or removing `destructive: true` / adding an ambient env fallback in `clean`/`uninstall`/`archive`/`restore`/`purge` fails the CLI tests, `document-only`, and the new wiring mutants.

## What Changes

- A new shared `case-ops.mjs` module under `packages/bizsim-pack/src/lib/` (registered as a Case I/O Kernel in `checks/gates/document-only.mjs`): export three shared high-order skeletons:
  - `withCaseMove`: unifies source real-path/directory validation, target boundary/real-path checks (`assertCaseTarget`, `assertRunSetChild`, `assertRealPath`), empty-target `lstatSync` handling, staging, atomic commit, and failure rollback across `archiveCase`, `restoreCase`, `importCase`, `migrateCase`, and `adopt`.
  - `withExternalCaseOutput`: unifies `assertOutputOutsideCase`, symlinked leaf and symlinked target-parent refusal, overwrite/--force checks, and atomic temp-stage commit across `exportCase` and `bsim pack --out`.
  - `transferCaseIdentity`: unifies clearing foreign `session_id: null` and recording `migrated_from` across `importCase` and `migrateCase`.
- `packages/bizsim-pack/src/lib/{case-archive,case-export,case-adopt}.mjs` and `packages/bizsim-pack/scripts/bsim/commands/{adopt,migrate,pack}.mjs`: delegate move, external-output, and identity transfer to `case-ops.mjs`, removing their ad-hoc boilerplate and `no-raw-case-fs` line exemptions.
- `packages/bizsim-pack/scripts/bsim/commands/{clean,uninstall,archive}.mjs` and `checks/gates/document-only.mjs`: declare `destructive: true` on `clean`, `uninstall`, `archive`, `restore`, and `purge`, and require `destructive: true` on `DESTRUCTIVE_COMMANDS` in `document-only` alongside `no-ambient-default-in-destructive-cli`.
- `_backlog/methods/bug-fix.md`: append a concise 5-item surface-triggered adversarial check list (FS/symlinks, error collapse, CLI ambient defaults, validator/renderer reachability, legacy upgrade state).
- `tests/cli/{adopt,archive,export,commands-errors}.e2e.mjs`, `tests/cli/commands.spec.mjs`, `tests/checks/gates/document-only.test.mjs`, `checks/mutants/run.mjs`: add red-before-fix tests for `adopt` symlinked target parent, `pack`/`export` symlinked target parent, `destructive: true` missing-target refusal under set `DSH_HOME`/`BSIM_WORKSPACE`, and wiring mutants.
- 明确不做：building the exhaustive auto-enumerated CLI/gate/cockpit chaos matrix (Change 3/3 `adversarial-fs-matrix`), rewriting `adopt`'s `session_id` preservation contract, or adding `ReadResult` / `strictNullChecks` ratchets (Issue 2).

## Capabilities

### New Capabilities

- none: `run-protocol` and `deployment` already exist.

### Modified Capabilities

- `run-protocol`: case-move operations (`archive`, `restore`, `adopt`, `migrate-case`, `import`), external case outputs (`export`, `pack --out`), and identity transfers (`import`, `migrate-case`) share canonical high-order skeletons.
- `deployment`: destructive CLI commands (`clean`, `uninstall`, `archive`, `restore`, `purge`) explicitly declare `destructive: true`, are enforced by `document-only`, and refuse missing explicit targets without ambient fallbacks.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/case-ops.mjs`, `packages/bizsim-pack/src/lib/{case-archive,case-export,case-adopt}.mjs`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/scripts/bsim/commands/{adopt,migrate,pack,clean,uninstall,archive}.mjs`, `checks/gates/document-only.mjs`, `_backlog/methods/bug-fix.md`, `tests/cli/{adopt,export,commands-errors}.e2e.mjs`, `tests/cli/commands.spec.mjs`, `tests/checks/gates/document-only.test.mjs`, `checks/mutants/run.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md` (re-cut).
- Compatibility: existing valid CLI and library invocations behave identically; `adopt` now also refuses a symlinked target workspace/runs parent or symlinked source, and `pack --out` / `export` also refuse a symlinked target parent directory and stage writes atomically.
- Acceptance: AC3 and the Change 2/3 portions of AC6/AC7 from `2026-11-23-domain-linter-and-chaos-matrix`.

## Decomposition

- source_issue: `2026-11-23-domain-linter-and-chaos-matrix`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: Change 1/3 established the AST domain linter and contained reads/writes; Change 2/3 unifies sibling case lifecycle and external-output operations into shared skeletons (`run-protocol` + `deployment`); Change 3/3 adds the exhaustive auto-enumerated chaos FS matrix (`skip_specs: true`).
- not_split_because: `withCaseMove`, `withExternalCaseOutput`, and `transferCaseIdentity` govern the same family of cross-case lifecycle operations (`archive`/`restore`/`adopt`/`migrate-case`/`import`/`export`/`pack`), and `destructive: true` closes the CLI command declaration contract in the same sweep.
- landing_order: `case-io-domain-linter` (1/3) -> `case-operation-skeletons` (2/3) -> `adversarial-fs-matrix` (3/3)

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/case-ops.mjs` (and `packages/bizsim-pack/src/lib/case-archive.mjs`)
- seam: protocol
- bounded question: Do sibling case-move, external-output, identity-transfer, and destructive CLI commands inherit uniform containment, symlink refusal, rollback, and no-ambient-default guarantees from shared skeletons rather than ad-hoc per-command code?
- adjacent contracts: `packages/bizsim-pack/src/lib/{paths,write,state}.mjs`, `checks/gates/document-only.mjs`, `checks/mutants/run.mjs`.
- evidence seam: `pnpm verify`, `tests/cli/{adopt,archive,export,commands-errors}.e2e.mjs`, `tests/cli/commands.spec.mjs`, `tests/checks/gates/document-only.test.mjs`, `checks/mutants/run.mjs`.
- not in scope: `adversarial-fs-matrix`, `ReadResult`, `no-silent-error-collapse`, `strictNullChecks` ratchet.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/` (`case-ops.mjs`) + `checks/gates/document-only.mjs`
- discovery entry: `bsim archive`/`restore`/`adopt`/`migrate-case`/`import`/`export`/`pack`/`clean`/`uninstall`/`purge`
- earliest capture layer: `case-ops.mjs` pre-write assertions and `document-only` `no-ambient-default-in-destructive-cli` gate

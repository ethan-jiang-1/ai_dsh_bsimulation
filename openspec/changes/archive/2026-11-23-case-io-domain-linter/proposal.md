# Proposal: case-io-domain-linter

## Why

After `2026-11-21-preventive-single-owners`, 42 archived defects (`BUG-184..225`, 15 P1) showed that `checks/gates/document-only.mjs` still leaves the primary recurrence channel open: `raw case read` relies on a 5-file regex allowlist, `raw file write` exempts 8 storage modules as whole files (`STORAGE_CHANNEL_FILES`), and direct `node:fs` calls remain active in case-domain modules (`research.mjs`, `calc.mjs`, `rerun.mjs`, `runs.mjs`, `new-case.mjs`, `check.mjs`, `routes.mjs`). Meanwhile `write.mjs#appendContained` does not open the target leaf with `O_NOFOLLOW`, and no static rule catches `existsSync -> write` TOCTOU sequences, duplicate exported predicates across files, ambient home/workspace fallbacks in destructive CLI commands, or hardcoded dev GUI ports (`3132`/`3080`) in tests.

Card: [`2026-11-23-domain-linter-and-chaos-matrix`](../../../_backlog/issues/2026-11-23-domain-linter-and-chaos-matrix.md).

## 可观察断言

- 入口: `pnpm verify` (`document-only` gate) and case CLI / cockpit entries (`bsim calc`, `bsim rerun`, `bsim index`, `bsim research`, `bsim check`, `createCase`, `/bizsim/final`).
- 看到: `document-only` parses product and test modules with the existing TypeScript AST, enforces all six domain rules with three explicit I/O domains and line-level reasoned exemptions (`// bizsim-lint-allow <rule>: <reason>`), rejects unreasoned or stale exemptions, and all case-domain modules above pass without raw `fs` bypasses while `appendContained` refuses a symlinked leaf via `O_NOFOLLOW` + `fstatSync(fd).isFile()`.
- 反例: adding `fs.readFileSync` to a case-domain module, adding an unreasoned or unused `// bizsim-lint-allow` comment, adding a duplicate `export function isRunDir`, calling `withPortBusy(3132)` without an exemption, or removing `O_NOFOLLOW` from `appendContained` causes `document-only` or `tests/lib/gates/artifact-gates.spec.mjs` + `checks/mutants/run.mjs` to fail red.

## What Changes

- `checks/gates/document-only.mjs`: upgrade from regex-only checks to a TypeScript-AST domain invariant linter using the existing `typescript` dependency; remove `STORAGE_CHANNEL_FILES` whole-file exemptions and the 5-file `raw case read` allowlist; enforce three I/O domains (Case & Run-Set Domain default-deny, DSH Home/Deployment Domain, Pack Metadata Domain) and line-level reasoned exemptions `// bizsim-lint-allow <rule>: <reason>` (rejecting unreasoned and stale exemptions); enforce six rules: `no-raw-case-fs`, `no-md-structure-rederive`, `no-exists-before-write-toctou`, `no-duplicate-exported-predicate`, `no-ambient-default-in-destructive-cli`, and `no-hardcoded-dev-port-in-tests`.
- `packages/bizsim-pack/src/lib/write.mjs`: harden `appendContained` with `O_NOFOLLOW` and `fstatSync(fd).isFile()` (mapping `ELOOP`/`EMLINK`/non-file to `G18`/`G19`), and add `rotateRunIterationDirs` so `rerun.mjs` rotates iteration directories through `assertRealPath` without raw `fs` imports.
- `packages/bizsim-pack/src/lib/research.mjs`, `packages/bizsim-pack/src/lib/workspace.mjs`, `packages/bizsim-pack/src/lib/case-create.mjs`, `packages/bizsim-pack/src/cockpit/{new-case,routes}.mjs`, `packages/bizsim-pack/scripts/bsim/commands/{calc,check,rerun,runs}.mjs`: route case-domain reads and writes through `caseFiles`/`writeAtomic`/`assertRealPath`/`readState`/kernel helpers; annotate remaining low-level storage primitives in non-kernel case modules (to be unified in `case-operation-skeletons`) with explicit line-level `// bizsim-lint-allow` reasons.
- `tests/checks/gates/document-only.test.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/cli/setup.e2e.mjs`, `tests/checks/dev/fresh-start.test.mjs`, `checks/mutants/run.mjs`, `docs/spec-trace.md`: add red-before-fix positive/negative unit tests for every linter rule, `O_NOFOLLOW` containment tests on `appendContained` via `bsim check` / gate audit seams, and wiring mutants.
- 明确不做：refactoring `archive`/`restore`/`adopt`/`migrate-case`/`import`/`pack`/`export` into `withCaseMove` / `withExternalCaseOutput` / `transferCaseIdentity` (Change 2/3 `case-operation-skeletons`), building the exhaustive CLI/cockpit chaos FS matrix (Change 3/3 `adversarial-fs-matrix`), introducing ESLint/Biome/Zod, migrating `.mjs` to `.ts`, or adding a 22nd repository gate.

## Capabilities

### New Capabilities

- none: `run-gates` and `run-protocol` already exist.

### Modified Capabilities

- `run-gates`: upgrade `document-only` to a TypeScript-AST domain invariant linter with six rules, three I/O domains, and line-level reasoned exemptions.
- `run-protocol`: close active case-domain raw `fs` bypasses and harden `appendContained` with `O_NOFOLLOW` + `fstatSync(fd).isFile()`.

## Impact

- Owner files: `checks/gates/document-only.mjs`, `packages/bizsim-pack/src/lib/{write,research,workspace,case-create,case-archive,case-export,case-adopt,init,run-settings,brief-render,manual,present-receipt,publish,trace}.mjs`, `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/cockpit/{cases,new-case,routes}.mjs`, `packages/bizsim-pack/scripts/bsim/commands/{adopt,calc,check,lifecycle,migrate,pack,rerun,research,runs}.mjs`, `tests/checks/gates/document-only.test.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/cli/setup.e2e.mjs`, `tests/checks/dev/fresh-start.test.mjs`, `checks/mutants/run.mjs`, `docs/spec-trace.md`, `checks/test/suite-census.json`, `checks/quality/coverage-baseline.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md` (re-cut).
- Compatibility: valid runs and DSH-home/deployment workflows behave identically; case-domain modules introducing raw `node:fs` calls or unreasoned/stale `bizsim-lint-allow` comments fail `document-only`; `appendContained` refuses a swapped symlink leaf.
- Acceptance: AC1, AC2, and the Change 1/3 portions of AC6/AC7 from `2026-11-23-domain-linter-and-chaos-matrix`.

## Decomposition

- source_issue: `2026-11-23-domain-linter-and-chaos-matrix`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: Split along OpenSpec capability boundaries and the per-change delta budget into three sequential slices: 1) `case-io-domain-linter` (`run-gates` + `run-protocol`); 2) `case-operation-skeletons` (`run-protocol` + `deployment`); 3) `adversarial-fs-matrix` (`skip_specs: true` test & mutant matrix).
- not_split_because: All six AST rules and the case-domain bypass closures enforce one "non-bypassable case I/O boundary" contract on `document-only` and `caseFiles`/`writeAtomic` and must pass the repository gate together.
- landing_order: `case-io-domain-linter` (1/3) -> `case-operation-skeletons` (2/3) -> `adversarial-fs-matrix` (3/3)

## Change Focus

- primary owner: `checks/gates/document-only.mjs` and `packages/bizsim-pack/src/lib/write.mjs`
- seam: gate
- bounded question: Does `document-only` enforce case-domain default-deny and all six domain AST rules without whole-file exemptions, while active case-domain commands/helpers and `appendContained` stay contained?
- adjacent contracts: `checks/gates/complexity.mjs` (shared `typescript` AST usage), `packages/bizsim-pack/src/lib/{read,paths}.mjs`, `checks/mutants/run.mjs`, `docs/spec-trace.md`.
- evidence seam: `pnpm verify`, `tests/checks/gates/document-only.test.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, and `checks/mutants/run.mjs`.
- not in scope: `withCaseMove` / `withExternalCaseOutput` / `transferCaseIdentity` skeletons, `adversarial-fs-matrix`, `ReadResult` / `strictNullChecks` ratchet.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/document-only.mjs` (domain linter) + `packages/bizsim-pack/src/lib/{read,write}.mjs` (contained case I/O)
- discovery entry: `pnpm verify` (`document-only`) and `bsim calc` / `rerun` / `index` / `research` / `check`
- earliest capture layer: `checks/gates/document-only.mjs` at `verify:fast` / pre-commit before runtime execution

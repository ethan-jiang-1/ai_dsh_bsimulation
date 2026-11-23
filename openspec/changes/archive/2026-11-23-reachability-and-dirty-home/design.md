# Design

## Context

Changes 1/3 and 2/3 hardened runtime error classification (`ReadResult` / AST catch rules) and static null boundaries (`STRICT_FILES`). This final `skip_specs: true` change closes the verification loop on Issue 2 without modifying any shipped source under `packages/bizsim-pack/src/` or `scripts/`.

## Goals / Non-Goals

- **Goals**:
  - Materialize a portable tracked fixture corpus (`legacy-homes`) representing real dirty/pre-upgrade host states: schema-v7 run bundle, schema-1 single-record `setup.json`, pre-upgrade `cwd`-is-run/blank viewer session log, and stale dead-PID `.bsim.lock` residue.
  - Prove bidirectional reachability between upstream validators (`validateBrief`, `readiness`, `postureFromSettings`, `readRunSettingsResult`, `buildProjection`, `processProjection`, `readCases`) and real client surface components (`Brief`, `briefNotReady`, `briefDocument`, `ProcessTab`, `processDocument`, `Cases`, `CaseCard`, `SettingsTab`, `settingsEntryLabel`).
  - Prove cross-consumer agreement across CLI (`bsim status`, `bsim check`, `bsim doctor`), Cockpit (`buildProjection`, `processProjection`, `readCases`), Host (`resolveRunForSession`, `webEgressDecision`), and Gates (`checkFinal`, `checkStructure`, `checkAgentPack`) on identical hostile, corrupt, escaped, and legacy-dirty bundles.
  - Lock down both suites with wiring mutants in `checks/mutants/run.mjs`.
- **Non-Goals**:
  - Editing `packages/bizsim-pack/src/` or `packages/bizsim-pack/scripts/`. Should these matrices reveal a genuine product bug, log an independent `BUG-*` card via `_backlog/methods/bug-fix.md` and resolve it outside this change before closing.

## Decisions

1. **In-process `reachability.spec.mjs` under `tests/lib/cockpit/` + subprocess `cross-consumer-dirty-home.e2e.mjs` under `tests/cli/`**:
   - Keeping renderer/validator enumeration in-process (using `hooksRuntime` + `loadBundle` without Chrome or spawning) preserves `pnpm test:spec` speed and satisfies the `.spec` lane rule (`no child process`).
   - Keeping real CLI `bsim` comparisons alongside Cockpit/Host/Gates in `.e2e.mjs` under `tests/cli/` satisfies the `.e2e` lane boundary and needs no `tests/lib/README.md` CLI waiver.
2. **Portable copy-to-temp materialization for `legacy-homes` fixtures**:
   - Tracked fixtures store relative tokens (`__WORKSPACE__`, `__RUN__`, `__PACK_DIGEST__`) and are copied/hydrated into `tempDir` at test runtime so zero machine-specific paths ever enter git.

## Alternatives

- Running full Chrome/DSH live UI probes as part of `pnpm test`: rejected because `pnpm test` is strictly browser-free (`dom-replay` / `dsh-page` live in `probes/`); testing the compiled/ESM `client/surfaces/*.mjs` components via `hooksRuntime` gives deterministic keyless coverage of every UI branch.

## Risks / Trade-offs

- **Discovering a latent product bug in `src/` during differential testing**: mitigated cleanly by `_backlog/methods/bug-fix.md` — keep Change 3/3 strictly source-clean (`packages/bizsim-pack/src/` untouched) and land any discovered bug through an independent `BUG-*` card + `prove-red` fix change before `--close`.

## Migration Plan

- Create `tests/fixtures/legacy-homes/`, `reachability` spec, and `cross-consumer-dirty-home` e2e suite; register fixtures/suites in `tests/README.md`, `tests/lib/README.md`, and `checks/test/suite-census.json`; add wiring mutants in `checks/mutants/run.mjs`; run full verification (`pnpm verify`, `pnpm test`, `pnpm test:mutants`, `pnpm openspec:check`), subagent blind review, then archive with `--skip-specs --close`.

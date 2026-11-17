# Proposal: run-cli-identity

## Why

The run-local `bsim` resolver decides *which pack runs a case*, and it answers with
the checkout's layout and the profile enumeration order:

- both resolvers end with a repository fallback: the POSIX `bin/bsim` resolves
  `<workspace>/../packages/bizsim-pack` and `bin/bsim.mjs` resolves
  `path.resolve(here, '../../..', 'packages/bizsim-pack')`. A user project has no
  `packages/bizsim-pack`; the branch only exists when the workspace is a checkout, so the
  comment "a moved case is self-sufficient" is false for the last branch.
- `bsim start`'s `.ts` branch runs the source CLI through `tsx/esm`, but `tsx` is a root
  `devDependency`: the pack declares no dependency on it, and a clean cwd fails with
  `ERR_MODULE_NOT_FOUND: Cannot find package 'tsx'`. An installed user who points
  `DSH_BIN` at a `.ts` file gets a launcher crash.
- `installedPack()` scans `$DSH_HOME/profiles/*`, prefers the profile named `bizsim`,
  and returns the first pack it finds. It never reads the case's `state.json`
  (`created_with: dsh-bizsim-pack@<version>`), so a 0.5.6 case can run `status/check/
  advance` through another profile's 0.5.5 pack. `accept-pack` can only notice after the
  fact; the checks themselves already ran under the wrong gates.

All three are one rule: **the resolver selects the pack the case records, from installed
locations only; a branch that needs the checkout is not a runtime branch.** The manual
already promises the installed order (BUG-111); the code must match.

Cards: [`BUG-112`](../../../_backlog/bugs/BUG-112-runtime-resolver-repo-fallback.md)
(primary), [`BUG-113`](../../../_backlog/bugs/BUG-113-bsim-start-tsx-dependency.md),
[`BUG-114`](../../../_backlog/bugs/BUG-114-runtime-resolver-pack-version.md).

## 可观察断言

- 入口: a real case's `./bin/bsim --which` and `bsim start --dsh <path>`, plus
  `pnpm test:checks`.
- 看到: with `BSIM_PACK` unset, `DSH_HOME` holding two profile packs of different
  versions, and a case recording one of them, `./bin/bsim --which` reports the recorded
  pack (or refuses with a message naming the recorded version); with no installed pack and
  no `PATH` bsim it exits 127 with the guidance, never a checkout path; `bsim start --dsh
  x.ts` refuses with a message naming the installed `dsh` instead of a `tsx` crash.
- 反例: restore the repository fallback or the profile-order selection; the named
  regressions go red.

## What Changes

- `src/lib/init.mjs`: the generated `bin/bsim` wrapper keeps the `BSIM_PACK` fast path and
  delegates everything else to `bin/bsim.mjs` (one resolver, no two copies of the branch
  order); the repository-layout paragraph and `REPO_FALLBACK` branch are removed.
- `scaffold/templates/run/bin/bsim.mjs`: `installedPack()` reads the case's
  `state.json` and selects the pack whose `package.json` version matches
  `created_with`; a mismatch refuses with the recorded and found versions; the
  repository fallback is deleted; `--which` names `BSIM_PACK`, `INSTALLED_PACK`, or
  `PATH`.
- `scripts/bsim/env.mjs`: `dshInvocation` refuses a `.ts` source CLI with an actionable
  message (the pack ships no TypeScript loader); `.mjs`/`.js` and binary entries are
  unchanged.
- Tests: three `fresh-start` regressions (no repository fallback; no `tsx` requirement;
  the recorded pack wins over profile order).
- 明确不做：changing `accept-pack`'s semantics, removing the `PATH` branch, or adding a
  TypeScript dependency to the pack.

## Capabilities

### New Capabilities

- none: runtime code and its resolver; the case protocol does not change.

### Modified Capabilities

- none: the manual's branch promise (BUG-111) and the resolver's code become the same
  (`skip_specs`: `src/lib/init.mjs`, a scaffold template, the CLI env helper, tests).

## Impact

- Owner files: `packages/bizsim-pack/src/lib/init.mjs`,
  `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`,
  `packages/bizsim-pack/scripts/bsim/env.mjs`,
  `tests/checks/dev/fresh-start.test.mjs`, `checks/test/suite-census.json`, plus the
  release re-cut (these files ship).
- Compatibility: `BSIM_PACK` still wins; single-profile cases and the Windows
  `bsim.cmd` path are unchanged; a case whose record names no version (legacy/imported
  `created_with: unknown`) keeps the previous `bizsim`-first order; `accept-pack` is
  untouched.
- Acceptance: the three regressions red before the change and green after;
  `pnpm test:checks`, `pnpm verify:fast`, and `prove-red` per card.

## Decomposition

- source_issue: `BUG-112-runtime-resolver-repo-fallback`
- change_count: 1
- this_change: none
- carried_issues: `BUG-113-bsim-start-tsx-dependency`, `BUG-114-runtime-resolver-pack-version`
- why_this_many: one resolver contract (installed locations, recorded identity) in three sites that must agree.
- not_split_because: the wrapper, the JS resolver, and the CLI launch path are one chain; splitting them would let a case still run under the wrong pack or a missing loader.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `bin/bsim.mjs` (the single resolver) + `src/lib/init.mjs` (the wrapper it generates)
- seam: state
- bounded question: Which pack runs a case, and what may the resolver depend on?
- adjacent contracts: the case record (`created_with`), `accept-pack`, the manual's branch list, the Windows `bsim.cmd`.
- evidence seam: `tests/checks/dev/fresh-start.test.mjs` with a two-profile `DSH_HOME` and a real case.
- not in scope: `accept-pack` semantics, the `PATH` branch, or a TypeScript loader dependency.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `scaffold/templates/run/bin/bsim.mjs` (the resolver) + the wrapper `init.mjs` generates
- discovery entry: `./bin/bsim --which` in a real case and `pnpm test:checks`
- earliest capture layer: the run-local resolver

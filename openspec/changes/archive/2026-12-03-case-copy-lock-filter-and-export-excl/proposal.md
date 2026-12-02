# Proposal: case-copy-lock-filter-and-export-excl

## Why

Two case-transfer defects violate the verifiable case copy/export contract (`run/lifecycle::Export and import transfer verifiable cases without DSH session logs or pointers`):
- `BUG-390`: `case-ops.mjs::countRegularTree` counts excluded files like `.bsim.lock`, so `bsim adopt` on a locked source always fails `copy verification failed`; meanwhile `adopt` and `export` only skip literal `.bsim.lock` and copy `.bsim.lock.reclaim` / `.bsim.lock.stale-*` / `.bsim.lock.*.tmp` residue into the destination or exported archive.
- `BUG-391`: `withExternalCaseOutput` checks `lstatOrNull(target)` before `exportCase` calls `writeTar` (`fs.renameSync`), so concurrent non-`--force` `bsim export --out <same>` processes all exit `0` and silently overwrite one another instead of allowing exactly one writer and refusing the rest.

## 可观察断言

- 入口: `bsim adopt` (`copyCaseInto`) and `bsim export` (`exportCase`)
- 看到: Adopting or exporting a case containing `.bsim.lock`, `.bsim.lock.reclaim`, `.bsim.lock.stale-*`, or `.bsim.lock.*.tmp` succeeds without copy-verification failure and omits all transient lock residue; concurrent non-`--force` `bsim export --out <same>` succeeds exactly once and refuses the other processes with `export target exists`.
- 反例: Reverting `isTransientLockName`/`countRegularTree` exclusion fails `tests/lib/case/adopt.spec.mjs`; reverting `writeAtomicOutput` `exclusive` (`linkSync`) fails `tests/cli/export.e2e.mjs`.

## What Changes

- Export shared `isTransientLockName(name)` in `packages/bizsim-pack/src/lib/case-ops.mjs` and add `{ excluded, excludeMatch }` support to `countRegularTree` and `copyCaseFiltered`.
- Wire `isTransientLockName` into `packages/bizsim-pack/src/lib/case-adopt.mjs` (both `countRegularTree` and `copyCaseFiltered`) and `packages/bizsim-pack/src/lib/case-export.mjs` (`collectCaseFiles`).
- Extract `buildTar(entries)` in `packages/bizsim-pack/src/lib/case-tar.mjs`; route `exportCase` through `withExternalCaseOutput`'s atomic write helper using `fs.linkSync` when `!force && !allowOverwrite` so concurrent non-force exports fail closed on `EEXIST`.
- Add 2 RED->GREEN regressions (`tests/lib/case/adopt.spec.mjs`, `tests/cli/export.e2e.mjs`) and refresh `checks/test/suite-census.json`.
- 明确不做：`migrate-case` stale-manual & lock-reclaim filtering (`BUG-366`) is handled in Cluster C8 (which will reuse `isTransientLockName`).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/case-ops.mjs`, `packages/bizsim-pack/src/lib/case-adopt.mjs`, `packages/bizsim-pack/src/lib/case-export.mjs`, `packages/bizsim-pack/src/lib/case-tar.mjs`
- Tests: `tests/lib/case/adopt.spec.mjs`, `tests/cli/adopt.e2e.mjs`, `tests/cli/export.e2e.mjs`, `checks/test/suite-census.json`
- Compatibility: `writeTar` signature/behavior, `--force` overwrite, and `bsim pack --out` (`allowOverwrite: true`) remain unchanged.
- Acceptance: Both regressions RED before fix and GREEN after; both cards pass `pnpm backlog:prove-red`; `pnpm verify:fast` green; independent review PASS.

## Decomposition

- source_issue: `BUG-390-adopt-fails-on-locked-source-and-leaks-reclaim-files`
- change_count: 1
- this_change: none
- carried_issues: `BUG-391-export-concurrent-overwrites-target-without-force`
- why_this_many: Both bugs share `packages/bizsim-pack/src/lib/case-ops.mjs` and `case-export.mjs` under the same case copy/export contract (`run/lifecycle::Export and import transfer verifiable cases without DSH session logs or pointers`).
- not_split_because: One shared owner (`case-ops.mjs` + `case-export.mjs`) and one transfer contract.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/case-ops.mjs`, `case-adopt.mjs`, `case-export.mjs`, `case-tar.mjs`
- seam: protocol
- bounded question: Exclude all transient lock files consistently across adopt/export copy & count paths, and publish non-force external outputs atomically without silent overwrites.
- adjacent contracts: `run/lifecycle::Case operations use contained I/O channels and reject invalid paths`
- evidence seam: `tests/lib/case/adopt.spec.mjs`, `tests/cli/export.e2e.mjs`
- not in scope: `migrate-case` (`BUG-366`, Cluster C8)
- triggered policies: `openspec/methods/bug-fix.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/case-ops.mjs`
- discovery entry: `bsim adopt`, `bsim export`
- earliest capture layer: `tests/lib/case/adopt.spec.mjs`, `tests/cli/export.e2e.mjs`

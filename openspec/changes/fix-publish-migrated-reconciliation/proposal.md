# Proposal: fix-publish-migrated-reconciliation

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

`presentedFinal` in `packages/bizsim-pack/src/lib/publish.mjs` accepted any two-level path under `migrated_from` (e.g. `work/scratch.txt`) because it compared `fs.realpathSync(candidateCase) === fs.realpathSync(source)` without checking `deliverables/FINAL.md` (`BUG-523`), and conversely rejected valid `migrated_from/deliverables/FINAL.md` evidence after `bsim adopt --move` removed the `migrated_from` directory because `fs.realpathSync(source)` threw `ENOENT` (`BUG-525`).

## 可观察断言

- 入口: `bsim publish <run>` (`publishRun` in `packages/bizsim-pack/src/lib/publish.mjs`).
- 看到: Adopted runs accept session-log `deliverables/presented` evidence only for `<migrated_from>/deliverables/FINAL.md` (and `<run>/deliverables/FINAL.md`) even after `adopt --move` deletes `migrated_from`, and reject non-FINAL files such as `work/scratch.txt`.
- 反例: Reverting `presentedFinal` in `packages/bizsim-pack/src/lib/publish.mjs` breaks both regression tests in `tests/lib/delivery/publish.spec.mjs`.

## What Changes

- Unify `presentedFinal` and `isPresentedFinal` on `canonicalPath` from `lib/paths.mjs`, matching only `canonicalPath(finalPath)` or `canonicalPath(path.join(migratedFrom, rel))` (`deliverables/FINAL.md`).
- 明确不做：Does not alter `logs/migration.json` schema or receipt-only fallback rules.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/publish.mjs`, `checks/test/suite-census.json`
- Compatibility: backward-compatible across all existing migrated/unmigrated runs.
- Acceptance: `tests/lib/delivery/publish.spec.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-523-publish-migrated-presented-accepts-non-final-file`
- change_count: 1
- this_change: `fix-publish-migrated-reconciliation`
- carried_issues: `BUG-525-publish-fails-after-adopt-move`
- why_this_many: Both bugs come from `presentedFinal`'s `migrated_from` reconciliation rule in `publish.mjs`.
- not_split_because: One shared `canonicalPath` target check solves both non-FINAL false acceptance (`BUG-523`) and `--move` deletion false rejection (`BUG-525`).
- landing_order: Single landing on `packages/bizsim-pack/src/lib/publish.mjs`.

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/publish.mjs`
- seam: gate
- bounded question: Does migrated publish reconciliation match `deliverables/FINAL.md` specifically and survive deleted `migrated_from` directories?
- adjacent contracts: `run/evidence`
- evidence seam: `tests/lib/delivery/publish.spec.mjs`
- not in scope: `case-adopt.mjs`, `present-receipt.mjs`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/publish.mjs`
- discovery entry: `bsim publish`
- earliest capture layer: L0 (`tests/lib/delivery/publish.spec.mjs`)

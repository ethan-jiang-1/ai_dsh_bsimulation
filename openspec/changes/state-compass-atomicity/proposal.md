# Proposal: state-compass-atomicity

## Why

- `BUG-239`: `mutateState` in `packages/bizsim-pack/src/lib/state.mjs` wrote `state.json` via `writeStateAtomic` before calling `writeCurrent` (`deriveCompass`). When `deriveCompass` threw (`GrammarError` G18 on `frame/GOAL.md` or `EISDIR`), `mutateState` threw an error to the caller while leaving the mutated `state.json` committed on disk and `CURRENT.md` stale.

## 可观察断言

- 入口: `mutateState` (`bsim advance` / `bsim decide` / `bsim session` 共享单锁状态写入器)
- 看到: 当 `deriveCompass` 或 `CURRENT.md` 写入失败时，`mutateState` 抛错且 `state.json` 与 `CURRENT.md` 均保持修改前状态。
- 反例: 若先 `writeStateAtomic` 再调用 `deriveCompass`，`state.e2e.mjs` 对应回归用例变红。

## What Changes

- `packages/bizsim-pack/src/lib/state.mjs`: validate `next` and compute `deriveCompass(runDir, next)` before committing `state.json` and `CURRENT.md` together through `writeTransaction`.
- `tests/lib/run/state.e2e.mjs`: add `mutateState does not commit state.json when deriving CURRENT.md fails`.
- 明确不做：不改变正常路径下 `state.json` `revision` 递增与 `CURRENT.md` 派生内容。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-protocol`: commit `state.json` and derived `CURRENT.md` transactionally in `mutateState` after `deriveCompass` succeeds.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/state.mjs`, `tests/lib/run/state.e2e.mjs`
- Compatibility: preserves existing `mutateState` return value, lock ordering, and `CURRENT.md` output.
- Acceptance: `node --test tests/lib/run/state.e2e.mjs`, `pnpm backlog:prove-red BUG-239-mutate-state-commits-before-current-fails`.

## Decomposition

- source_issue: `BUG-239-mutate-state-commits-before-current-fails`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo bug fix on `mutateState` state/compass transaction atomicity.
- not_split_because: single owner (`state.mjs#mutateState`).
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/state.mjs`
- seam: state
- bounded question: Does `mutateState` leave `state.json` unchanged if deriving or writing `CURRENT.md` fails?
- adjacent contracts: `deriveCompass` (`navigation.mjs`), `writeTransaction` (`write.mjs`).
- evidence seam: `tests/lib/run/state.e2e.mjs`.
- not in scope: `rotateRunIterationDirs` (`BUG-235`), `publishRun` (`BUG-240`).
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/state.mjs`
- discovery entry: `tests/lib/run/state.e2e.mjs`
- earliest capture layer: `tests/lib/run/state.e2e.mjs` (`e2e`)

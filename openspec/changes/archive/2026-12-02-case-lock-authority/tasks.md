# Tasks

## 1. Red first

- [x] 1.1 `tests/cli/concurrency.e2e.mjs`: archive waits for a live writer lock and never moves a bundle under it
- [x] 1.2 `tests/lib/case/case-archive.spec.mjs`: a dead lock is reclaimed and never travels into the archive (replaces the old "refuses a locked case" case)

## 2. The fix

- [x] 2.1 `case-archive.mjs`: run check + sidecar + rename inside `withLock(source, …)`; delete the sampling pre-check
- [x] 2.2 remove the carried `<target>/.bsim.lock` after a successful rename, inside the same hold

## 3. Sighting

- [x] 3.1 Real entry: run `bsim archive` while a `bsim` writer holds the case; record the wait and the archived bundle's contents
- [x] 3.2 Falsifier: restore the sampling pre-check; the e2e case goes red; restore the fix

## Delivery Record

- 外部行为: an archive joins the writer lock, waits for a live writer, and leaves no lock in the archive.
- 影响面: `packages/bizsim-pack/src/lib/case-archive.mjs`, `tests/cli/concurrency.e2e.mjs`, `tests/lib/case/case-archive.spec.mjs`, the BUG-344 card, `docs/reference/spec-trace.md`, this change's delta.
- 验收面: L2
- 证据等级: deterministic test
- 失败类: persistence (a split commit), lock lifecycle (a carried lock)
- 选层理由: the lock is cross-process; an in-process test cannot show the wait, so the e2e lane is the lowest lane that sees the class.
- 台阶: 4 (spawned product, real lock holder)
- 实际跑了什么:
  - `node --test tests/cli/concurrency.e2e.mjs tests/lib/case/case-archive.spec.mjs` → 22 pass / 0 fail
  - `pnpm backlog:prove-red BUG-344` → RED then GREEN
  - `pnpm verify:fast`
- 证据坐标: `tests/cli/concurrency.e2e.mjs`（新用例）、`tests/lib/case/case-archive.spec.mjs`（死锁回收）、BUG-344 的 `## 红绿证据`
- 先红检查: `bsim: refusing to archive a locked case; wait for bsim to finish: …/.bsim.lock`，exit 2（期望 0）
- 未执行的检查: none

## Deviation Register

- none: no deviation from the planned scope.

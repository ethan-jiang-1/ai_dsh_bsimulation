# Tasks

## 1. One identity for a failed write

- [x] 1.1 Red: `tests/cli/commands-errors.spec.ts :: a failed audit append names the artifact, not the host path` — red on `/var/`, `EISDIR`, and the host path in the `check` append, the symlink refusal, and the `research plan` derived write.
- [x] 1.2 Implement `value.fsFailureCategoryOf`; render `<run-relative artifact>: <class>` in `writeAtomic`, `appendContained`, `writeTransaction`; render the relative path in the containment walker's `G18`/`G17` sentences.
- [x] 1.3 Delete the two duplicate errno tables in `read.ts` and ask the shared classifier (sentences unchanged).
- [x] 1.4 Move the three assertions that pinned the old wording to the class sentence; the rollback behavior they assert is unchanged (the restore one now also asserts the `G19` sentence).
- [x] 1.5 Review sweep: render the rerun rotation, the run lock, and the purge audit sink through the same clause; close the platform-specific host-path assertion (assert the absolute case path, not a host prefix) and accept `G19|G20` where the owning writer changed.
- [x] 1.6 Fault-inject both halves of the purge audit: the directory pre-check, the read-only open, and a `writeSync` ENOSPC that reaches the write clause.

## 2. Sighting

- [x] 2.1 Real entry: `bsim check <case> --gate structure` over a real case whose `logs/checks.md` is a directory, and `bsim research plan <case> --file plan.json` whose `research/RESEARCH_PLAN.md` is a directory; both now print `G19: cannot append logs/checks.md: it is a directory, not a regular file` / `G19: cannot write research/RESEARCH_PLAN.md: ...`.
- [x] 2.2 Falsifier: restore `errorMessageOf(error)` in `writeAtomic`/`appendContained` and the `cursor`-based `G18` text; the named regression goes red on the host path; `pnpm backlog:prove-red BUG-787-write-failure-absolute-path` shows RED then GREEN.

## Delivery Record

- 外部行为: a failed case write or audit append names the run-relative artifact and the failure class (directory / symlink / permission / space / missing / atomic), keeps the `G18`/`G19`/`G20` rule id, and never shows the host path, the temp name, or the errno. Success paths, the audit row format, and the read-path sentences are unchanged.
- 影响面: `packages/bizsim-pack/src/lib/write.ts`, `packages/bizsim-pack/src/lib/paths.ts`, `packages/bizsim-pack/src/lib/value.ts`, `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/case-ops.ts`, `tests/cli/commands-errors.spec.ts`, `tests/lib/case/case-archive.spec.ts`, `tests/contracts/defensive-coverage.spec.ts`. 同窗口（由并行的 `command-commit-integrity` 修改，不属于本 change）：`packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/publish.ts`, `packages/bizsim-pack/src/lib/research.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/scripts/bsim/commands/compat.ts`, `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/scripts/bsim/commands/research.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: error-text identity / rule drift — a second rendering of the same failure keeps the raw host answer.
- 选层理由: the sentence only exists after a real command over a real case reaches the write, so the proof is the in-process CLI handler at the shipped entry (`.spec`); a pure helper test cannot show that `check` wraps it in its own prefix.
- 台阶: n/a
- 实际跑了什么:
  - `vitest run tests/cli/commands-errors.spec.ts` → 24 passed
  - `vitest run tests/lib/case/case-archive.spec.ts tests/contracts/defensive-coverage.spec.ts` → 24 passed
  - `vitest run` over the ten affected suites (`commands-errors`, `paths`, `artifact-gates`, `brief.e2e`, `case-archive`, `case-export`, `commands`, `publish`, `transaction-matrix`, `state.e2e`) → 250 passed
  - `pnpm test` → 305 files, 2913 cases passed (re-run after the review sweep)
  - `pnpm verify --strict-warnings` → 32 gates PASS (all four evidence lines ✅)
  - `vitest run tests/cli/commands-errors.spec.ts tests/lib/case/case-archive.spec.ts tests/lib/run/state.e2e.ts tests/cli/lifecycle.e2e.ts` → 70 passed, then `case-archive` 21 passed with the three purge faces
  - `pnpm backlog:prove-red BUG-787-write-failure-absolute-path` → RED then GREEN (re-run after the review sweep)
- 证据坐标: `tests/cli/commands-errors.spec.ts` `a failed audit append names the artifact, not the host path`
- 先红检查: the red run failed on `no host path, errno, or temp name` while asserting the shipped `check` sentence — it observed the contract, not a missing module or a broken fixture. The review then replayed the same card at HEAD and found two faces the first red did not cover (the rerun rotation and the lock), plus one sibling (the purge audit sink); all three are now asserted in the same regression.
- 未执行的检查: `pnpm verify:ci` (`--full`) — CI/release own it

## Deviation Register

- none: the three updated assertions pin the old sentence, not the behavior; the rollback, the rule id, and the artifact they assert are unchanged.

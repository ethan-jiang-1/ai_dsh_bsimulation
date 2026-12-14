# Tasks

## 1. The primitive

- [x] 1.1 `mutateStateWithAudit` accepts `appends` (existing text + row, header when the file is absent) and `entries` (full text); `state.ts`'s pinned export list stays as it is.
- [x] 1.2 `write.ts::writeTransaction` names every commit and rollback entry (BUG-787's sentence); the transaction matrix already fails each rename position.

## 2. The research chain (786 → 784 → 785 → 792)

- [x] 2.1 BUG-786 red: `a research plan whose derived Markdown write fails leaves no plan.json`; `writePlan` becomes `planTexts` + one transaction.
- [x] 2.2 BUG-784 red: `a research approve whose plan write fails leaves no decision row`; `appendDecision` takes `entries`, approve commits the row and the plan together.
- [x] 2.3 BUG-785 red: `a research record whose BASIS append fails leaves no result and no source`; `record` composes four files into one transaction.
- [x] 2.4 BUG-792 red: `a research accept whose BASIS write fails leaves no readiness change`; `accept` composes sources/BASIS/journal into one transaction.

## 3. The lifecycle chain (781 → 782 → 783 → 791)

- [x] 3.1 BUG-781 red: `a publish whose audit append fails leaves the status and the log unchanged`; `accept()` commits state + PASS row + frozen summary once.
- [x] 3.2 BUG-782 red: `a rerun whose audit append fails leaves no rotation and no state change`; rotation then one commit, undo on failure.
- [x] 3.3 BUG-783 red: `a block_disposition whose state commit fails leaves no feedback answer`; the answer row joins the decision transaction.
- [x] 3.4 BUG-791 red: `a close whose trace freeze fails leaves the run at validated`; the summary text joins the close commit.

## 4. The single-write siblings (788 → 789 → 790)

- [x] 4.1 BUG-788 red: `a session link whose journal append fails leaves no session_id`; state + journal one commit.
- [x] 4.2 BUG-789 red: `an accept-pack whose audit append fails leaves no pack_accept`; state + check row one commit.
- [x] 4.3 BUG-790 red: `a block whose journal append fails leaves no request behind`; two appends one transaction.

## 5. The class asset

- [x] 5.1 One command × write-point matrix: five representative cells (`block`, `accept-pack`, `research plan`, `research record`, `session`) assert the whole case byte-identical and zero new rows; the helper-level `tests/lib/run/transaction-matrix.spec.ts` owns the after-first-rename rollback at every position. Each of the eleven regressions asserts its own failing artifact and class.

## 6. Sighting

- [x] 6.1 Real entry: each command over a real case (`bsim` CLI), with the second write target swapped for a directory; the eleven cards' 复现 and 先红 lines record exit code and the before/after disk state.
- [x] 6.2 Falsifier: each card's reverse patch in a throwaway worktree; `pnpm backlog:prove-red <card>` RED then GREEN for all eleven.

## Delivery Record

- 外部行为: a command that writes more than one fact file (state, compass, decision ledger, audit row, journal, research view, frozen summary) either commits all of them or leaves the case byte-identical; a failed command names the failing artifact and the class. No artifact format, row format, phase graph, or validation-guard refusal text changes — a failed multi-file commit names its transaction entry (`G20`) where a single-file writer used to (`G19`).
- 落地提交: `2995135f`（BUG-786 与共享原语）以及本 change 之后的全部提交：`c3703825`（其余十个成员）、`743178c3`（证据）、`26dac437`/`ff050871`/`09edf4c5`/`00f550f5`/`69f938ce`（review 响应）。
- 影响面: `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/write.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/research.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/lib/publish.ts`, `packages/bizsim-pack/scripts/bsim/commands/research.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`, `packages/bizsim-pack/scripts/bsim/commands/compat.ts`, `tests/cli/commands.spec.ts`, `tests/lib/delivery/publish.spec.ts`, `tests/lib/host/host-session-link.spec.ts`, `tests/lib/case/compat.e2e.ts`, `tests/lib/method/research.e2e.ts`, `tests/contracts/module-surface.spec.ts`, `tests/contracts/defensive-coverage.spec.ts`, `tests/helpers/refusal.ts`. 同窗口（由已归档的 `write-failure-identity` 的 `864254c1`/`3b688c3c` 修改，不属于本 change）：`packages/bizsim-pack/src/lib/value.ts`, `packages/bizsim-pack/src/lib/case-ops.ts`
- 明确不做: `advance` 在 gate 之前重写 `CURRENT.md`（派生视图、自愈、只重写派生文件）与 `status` 的 `CURRENT.md` 单写，二者是设计内的非成员；`archive`/`restore`/`migrate`/`init` 的目录移动与 staging 各自已有回滚/单次 rename。
- 验收面: L0
- 证据等级: deterministic test
- 失败类: commit ordering / half-commit — a command commits one fact and fails the next, leaving a world no retry can repair.
- 选层理由: the half-commit only exists inside a real handler over a real case whose second write target is broken, so each card's proof is the shipped command at its real entry; the pure `writeTransaction` matrix cannot show which command forgot the helper.
- 台阶: n/a
- 实际跑了什么:
  - `vitest run` over the thirteen affected suites (commands, publish, session-link, compat, research, lifecycle, failure-rerun, state, module-surface, defensive-coverage, did-settlement, commands-errors, transaction-matrix) → 197 passed
  - `pnpm test` → 305 files, 2914 cases passed
  - `pnpm verify --strict-warnings` → 32 gates PASS (all four evidence lines ✅)
  - `pnpm backlog:prove-red <card>` per member → eleven RED/GREEN pairs
- 证据坐标: the eleven `- 永久回归:` lines in the member cards, plus `tests/cli/commands.spec.ts :: one command, one commit: a failed second write leaves the case byte-identical`
- 先红检查: every red observed the half-committed world (status/iteration/rotation/row/readiness survived, or the second request appeared), not a missing module or a broken fixture; the per-card 先红 lines record the received value.
- 未执行的检查: `pnpm verify:ci` (`--full`) — CI/release own it

## Deviation Register

- none

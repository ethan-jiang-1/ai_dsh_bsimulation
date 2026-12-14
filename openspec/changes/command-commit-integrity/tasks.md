# Tasks

## 1. The primitive

- [ ] 1.1 `mutateStateWithAudit` accepts `appends` (existing text + row, header when the file is absent) and `entries` (full text); `state.ts`'s pinned export list stays as it is.
- [ ] 1.2 `write.ts::writeTransaction` names every commit and rollback entry (BUG-787's sentence); the transaction matrix already fails each rename position.

## 2. The research chain (786 → 784 → 785 → 792)

- [ ] 2.1 BUG-786 red: `a research plan whose derived Markdown write fails leaves no plan.json`; `writePlan` becomes `planTexts` + one transaction.
- [ ] 2.2 BUG-784 red: `a research approve whose plan write fails leaves no decision row`; `appendDecision` takes `entries`, approve commits the row and the plan together.
- [ ] 2.3 BUG-785 red: `a research record whose BASIS append fails leaves no result and no source`; `record` composes four files into one transaction.
- [ ] 2.4 BUG-792 red: `a research accept whose BASIS write fails leaves no readiness change`; `accept` composes sources/BASIS/journal into one transaction.

## 3. The lifecycle chain (781 → 782 → 783 → 791)

- [ ] 3.1 BUG-781 red: `a publish whose audit append fails leaves the status and the log unchanged`; `accept()` commits state + PASS row + frozen summary once.
- [ ] 3.2 BUG-782 red: `a rerun whose audit append fails leaves no rotation and no state change`; rotation then one commit, undo on failure.
- [ ] 3.3 BUG-783 red: `a block_disposition whose state commit fails leaves no feedback answer`; the answer row joins the decision transaction.
- [ ] 3.4 BUG-791 red: `a close whose trace freeze fails leaves the run at validated`; the summary text joins the close commit.

## 4. The single-write siblings (788 → 789 → 790)

- [ ] 4.1 BUG-788 red: `a session link whose journal append fails leaves no session_id`; state + journal one commit.
- [ ] 4.2 BUG-789 red: `an accept-pack whose audit append fails leaves no pack_accept`; state + check row one commit.
- [ ] 4.3 BUG-790 red: `a block whose journal append fails leaves no request behind`; two appends one transaction.

## 5. The class asset

- [ ] 5.1 One command × write-point matrix: every member's injected sink, asserting each artifact byte-identical and zero new rows, including a failure after the first rename.

## 6. Sighting

- [ ] 6.1 Real entry: each command over a real case (`bsim` CLI), with the second write target swapped for a directory; record exit code and the before/after disk state.
- [ ] 6.2 Falsifier: each card's reverse patch in a throwaway worktree; `pnpm backlog:prove-red <card>` RED then GREEN.

## Delivery Record

- 外部行为:
- 影响面:
- 验收面: L0
- 证据等级: deterministic test
- 失败类:
- 选层理由:
- 台阶: n/a
- 实际跑了什么:
- 证据坐标:
- 先红检查:
- 未执行的检查:

## Deviation Register

- none

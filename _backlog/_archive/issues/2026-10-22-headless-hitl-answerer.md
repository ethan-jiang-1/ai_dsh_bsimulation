# Issue: Headless HITL answerer

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 是

## 问题与期望结果

`ask_user_question` has no answerer in a headless `session/follow` run. H0/H1/H2
currently work only with operator-supplied answers or the Web UI. A full run
cannot be autonomously driven without a UI.

Expected: a host-side answerer can answer a pending question from a run-scoped
answer file, labels the answer as operator-supplied, and fails closed when the
file/answer is absent. It must not fabricate a human decision.

## 当前情况

- DSH owns `ctx.userQuestions`, the `user-questions/request` waterfall, and the
  `answer` Remote method.
- The pack has no host-side answerer; headless probes avoid questions.
- `runs/sample-2/H1-REVIEW.md` is a human decision; it must not be automated by
  this feature.

## 未决问题

- Answer file schema and location (`human/ANSWERS.json` vs per-checkpoint file)?
- Should the answerer be mounted in the Lead preset or a separate host plugin?
- How does the answerer know the session cwd/run bundle?
- What is the audit label in the session/decision record?

## 下一步

Create one OpenSpec change under `run-protocol`; write a design; add a red
headless test with a fixture answer file; implement the minimal answerer; verify
that a missing answer fails closed.

## 方案与取舍

- Prefer a host-side `user-questions` answerer over a UI-only path.
- Do not let the Lead answer its own HITL; that would collapse the human
  authority boundary.
- Do not make the answer file a second state authority; it is an input, the DSH
  session log remains the trace.

## 验收标准

- A headless run with a prepared H0 answer completes the `ask_user_question`
  call; the result is labelled operator-supplied.
- Missing/ambiguous answers leave the question pending or fail closed; no
  fabricated answer.
- `pnpm verify`, `pnpm test`, `openspec validate --strict` green.
- No global DSH changes.

## Change map

- change_count: 1
- changes: headless-hitl-answerer
- why_this_many: one HITL answerer contract in `run-protocol`, one landing, one
  red test; the answer-file format and fail-closed behavior must land together
- not_split_because: no second capability; cockpit is a separate UI contract
- landing_order: 1/1

## 落地关联

- change: headless-hitl-answerer (2026-10-22, archived as `2026-10-22-headless-hitl-answerer`)

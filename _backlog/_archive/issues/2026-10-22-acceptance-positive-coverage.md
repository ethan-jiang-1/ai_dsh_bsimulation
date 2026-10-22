# Issue: acceptance is negative-only and has no single owner

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Task | 毕业门: 已过 | 可关闭: 否

## 问题与期望结果

The repo can prove that bad input is rejected far better than it can prove that
good input completes. That asymmetry hid a terminal deadlock (BUG-001) and turned
the spec suite into a red-detector that a permanently-failing system would pass.

Expected: every capability states at least one success path and one failure path,
one table owns phase/gate membership, and `docs/evaluation.md` maps each face to
an owner, an artifact, a command, and an evidence class.

## 当前情况

Measured 2026-10-22:

- 32 `THEN` lines across `openspec/specs/`; ~24 are failure-shaped
  (`fails`, `refused`, `unchanged`, `missing`) and ~10 are success-shaped. No
  requirement states "a compliant run reaches `closed`".
- Gate membership lives in five places: `GATES` and `CHECKS`
  (`src/lib/check.mjs:10-21`), `PHASE_GATES` (`:25-34`), the `all` list
  (`:56-59`), `workspace/AGENTS.md:105`, and `docs/design/50-run-state.md:85-90`.
  Adding a gate needs four to six coordinated edits.
- `docs/evaluation.md:5-11` has no Owner column, and L4 is defined twice: "real BP
  + human review" (`guides/60:49-51`) and "controlled observation, not a real
  human review" (`evaluation.md:11`).
- L4's artifact (`runs/sample-1`) fails today's `structure` gate
  (`basis_digest: null`) and `trace` gate, yet the face still reads as achieved.
- `preset-smoke` and `release-smoke` are named in `evaluation.md:8-9` and exist
  nowhere in the tree.

## 未决问题

- Is `evaluation.md` a contract (gated) or a status page (prose)? Recommendation:
  a status page that links one runnable command per face, with the face's
  evidence class named.
- Do we keep the `quick_review` route that can enter `candidates` and is then
  blocked at `validated` by the PEV gate (`design/50:92-93`)? Recommendation:
  forbid `reviewed -> candidates` for `quick_review` in the transition table so
  the trap is visible before the agent walks into it.

## 下一步

1. Collapse gate membership into one table (id, check, phase set, next action) and
   derive `GATES`, help text, and the docs table from it.
2. Add the missing positive scenarios; each maps to a test that fails when the
   success path is removed.
3. Rebuild `evaluation.md` columns: face / proves / owner / artifact / command /
   evidence class / current status.
4. Mark L4 historical until a fresh fixture run closes under the fixed gates.

## 验收标准

- One table is the only source of gate/phase membership; a test compares the
  docs and help to it.
- Every capability has at least one success scenario with a passing test.
- A reader can run one command per face and see the stated result.

## Change map

- change_count: 1
- changes: `2026-10-22-positive-acceptance-scenarios`
- why_this_many: the success scenarios are one reviewed contract; the gate table
  refactor and the doc pins are 0-change implementation that landed alongside
- not_split_because: the table refactor and the success paths are one acceptance
  seam; splitting them would leave the docs describing a matrix the code had not
  adopted
- landing_order: 1/1

## 落地关联

- change: `2026-10-22-positive-acceptance-scenarios` (archived 2026-10-22)
- 0-change work landed with it: `PHASE_GATES` collapsed to one table with an
  `all`/`long` split; `tests/contracts/doc-contract.test.mjs` pins the documented
  gate list and advance matrix; `docs/evaluation.md` gained owners and marked L4
  historical.

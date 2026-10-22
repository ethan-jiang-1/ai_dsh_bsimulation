# Issue: publishing must verify the present record

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Task | 毕业门: 已过 | 可关闭: 是

## 问题与期望结果

`bsim publish` marks a run `accepted_working_view` after checking only that the
phase is `closed` and `deliverables/FINAL.md` exists. The documentation says
`closed` requires a `present` record, and every real delivery already emits a
`deliverables/presented` event in the DSH session log, but nothing verifies it.

Expected: publishing requires a `deliverables/presented` record naming the
run’s FINAL file. A missing session link, log, or present record fails without
changing status and leaves a FAIL row in `logs/checks.md`.

## 当前情况

- `publish.mjs` checks phase + FINAL only.
- `runs/sample-1` was published and its session log has one
  `deliverables/presented` event with
  `data.files[0].path = …/runs/sample-1/deliverables/FINAL.md`.
- `docs/design/50-run-state.md` says “`closed` requires FINAL and a `present`
  record”; `docs/design/70` and the deliver skill say “no present = no delivery”.
- The documented order is check final → publish → present, which makes present
  unenforceable at publish.

## 未决问题

- Enforce at `advance --to closed` or at `publish`? (Publish: present happens
  after close; enforcing at close would deadlock the order.)
- Match by event type only, or by the FINAL path? (Path: a present of some other
  file must not satisfy the delivery.)
- What happens to an already-published run? (No re-check; status is history.)

## 下一步

One `run-protocol` change: publish verifies the present record, the docs/skill
order becomes close → present → publish, and a keyless test builds a fake
session log with and without the event.

## 方案与取舍

- The DSH session log is the raw trace; `deliverables/presented` is the host’s
  own record of the `present` tool. Do not add a `bsim present` command that
  would duplicate it.
- Failure logs a FAIL row before throwing, so the audit trail shows the attempt.
- Keep the `closed` phase gate unchanged: present is a delivery act after the
  terminal phase, not a phase transition.

## 验收标准

- A closed run with FINAL and a matching present event publishes; status becomes
  `accepted_working_view`; a PASS row is appended.
- Without the event, publish throws, status is unchanged, and a FAIL row exists.
- An event naming a different file does not satisfy the check.
- Unset `DSH_HOME` fails with an actionable message, not a stack trace.
- `pnpm verify`, `pnpm test`, `openspec validate --strict` green.

## Change map

- change_count: 1
- changes: publish-requires-present
- why_this_many: one capability (`run-protocol`), one observable publish
  contract; the check, the doc order, and the test land together.
- not_split_because: no second capability; the FINAL-present rule is the same
  delivery seam.
- landing_order: 1/1

## 落地关联

- change: publish-requires-present
  (archived as `2026-10-22-publish-requires-present`)
- evidence: `tests/lib/publish.test.mjs` (present / missing / wrong path / unset
  home); `pnpm test` 60/60; `pnpm verify` 9/9; `openspec validate --strict`
- audit: `_backlog/research/2026-10-22-repo-hygiene-audit.md` finding S3
  (present record)

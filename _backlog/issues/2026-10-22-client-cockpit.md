# Issue: Read-only BizSim cockpit

> 立卡: 2026-10-22 | 状态: 推敲中 | 类型: Feature | 毕业门: 未过 | 可关闭: 否

## 问题与期望结果

The pack has no client bundle; users see only the `BizSim Lead` preset, not the
run state. The first wave deliberately deferred the cockpit.

Expected: one read-only right-sidebar/tab in the DSH Web UI showing phase, Basis
gaps, scenario matrix, panel consensus/dissent, pending HITL, and a link to
`FINAL.md`. It must not write run files or duplicate the Team task board.

## 当前情况

- `src/client/README.md` is a P5 placeholder.
- `docs/design/40-cockpit.md` defines the intended tab and read-only rules.
- No host projection/RPC for a client to read the run bundle exists yet.
- `present` and generic tool cards exist as fallback.

## 未决问题

- Host RPC shape vs client reading a projection; which is the single read path?
- DSH client slot/route for one right-sidebar tab.
- How to handle a run that is not the active session cwd?
- How to show HITL pending without duplicating `ui-user-questions`?

## 下一步

Create one OpenSpec change for a new `cockpit` capability; write a design for a
host read-only projection plus a minimal client tab; add a keyless contract test
for the projection and a client mount smoke; land one small panel first.

## 方案与取舍

- Read-only first; no "adjust the Lead" write path in v1.
- One host projection, one client consumer; no second state file.
- Use DSH client slots; do not fork the Web shell.

## 验收标准

- The tab appears in the dev Web UI and shows the current run's phase + Basis
  gap count + scenario names + panel status + FINAL link.
- It never writes `state.json` or any run file.
- `pnpm verify`, `pnpm test`, `openspec validate --strict` green.
- No global DSH changes.

## Change map

- change_count: 1
- changes: client-cockpit
- why_this_many: one new `cockpit` capability; the host projection and client
  tab are one reviewed contract and one landing
- not_split_because: no existing capability owns UI; splitting host/client would
  leave an unusable half-change
- landing_order: 1/1

## 落地关联

- change: client-cockpit (proposed, not created yet)

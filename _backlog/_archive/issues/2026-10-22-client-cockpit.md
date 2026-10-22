# Issue: Read-only BizSim cockpit

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 否

## 问题与期望结果

The pack has no client bundle; users see only the `BizSim Lead` preset, not the
run state. The first wave deliberately deferred the cockpit; the sequencing note
now places it after the run contract stabilizes.

Expected: one read-only right-sidebar/tab in the DSH Web UI showing phase, Basis
gaps, scenario matrix, panel consensus/dissent, pending HITL, and a link to
`FINAL.md`. It must not write run files or duplicate the Team task board.

## 当前情况

- `src/client/README.md` is a P5 placeholder.
- `docs/design/40-cockpit.md` defines the intended tab and read-only rules.
- No host projection/RPC for a client to read the run bundle exists yet.
- `present` and generic tool cards exist as fallback.
- The run contract changes in I2–I5 (source ledger, frame, iteration binding,
  D-ID/FINAL); building the cockpit before I5 would chase a moving shape.

## 决议

**One host read-only projection + one client tab, after I5.** The client never
reads `runs/` directly and never writes; the projection is the single read path.

Decisions:

- **Read path:** a host service (registered by the pack) reads the run bundle and
  returns a small JSON projection (`phase`, `status`, `iteration`, Basis gap
  count, scenario names, panel status, pending HITL decision, FINAL path). The
  client fetches the projection; no filesystem scan from the browser.
- **Slot:** one right-sidebar/tab via a DSH client slot; no shell fork, no new
  route. `dsh.client.inject` and the client bundle are wired in the pack.
- **Run selection:** the session’s cwd run is the default; the projection names
  the run id and path. A run outside the cwd is shown only when the host passes
  it explicitly; the client does not guess.
- **HITL:** show a read-only indicator and a link to the decision; do not
  duplicate `ui-user-questions` or add a second answer path.
- **Writes:** none. No “adjust the Lead” button in v1; the cockpit is observation.
- **Change:** `2026-10-22-client-cockpit` (new `cockpit` capability), one change.

## 方案与取舍

- Read-only first; no “adjust the Lead” write path in v1.
- One host projection, one client consumer; no second state file.
- Use DSH client slots; do not fork the Web shell.
- A host projection is chosen over the client reading files: the browser cannot
  read the run bundle, and a second read path would drift from `bsim`.
- Deferring to after I5 is deliberate: the FINAL/panel/Basis shape must be stable
  before a UI consumes it.

## 未决问题

None blocking. The change design owns the projection schema and the slot
registration details; the read-only rule and the I5 dependency are fixed.

## 下一步

One change for a new `cockpit` capability; write the design for the host
projection plus the minimal client tab; add a keyless contract test for the
projection and a client mount smoke; land one small panel first.

## 验收标准

- The tab appears in the dev Web UI and shows the current run’s phase + Basis
  gap count + scenario names + panel status + pending HITL + FINAL link.
- It never writes `state.json` or any run file; the projection is read-only.
- A run outside the session cwd is shown only when the host passes it; the
  client does not scan `runs/`.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; the page probe covers
  the tab and the projection.
- No global DSH changes; the pack remains the only client owner.

## 依赖与顺序

- Depends on: I5 (stable FINAL/D-ID shape), and ideally I4 (iteration/status).
- Unlocks: a human can observe a run without reading files; it does not block the
  gap-closing waves.
- I10 is deliberately last; a UI before I5 would chase a moving contract.
- See [sequencing](../research/programs/bizsim-harness-gap/sequencing.md) §3.

## Change map

- change_count: 1
- changes: 2026-10-22-client-cockpit
- why_this_many: one new `cockpit` capability; the host projection and client
  tab are one reviewed contract and one landing
- not_split_because: no existing capability owns UI; splitting host/client would
  leave an unusable half-change
- landing_order: 1/1 (after I5)

## 落地关联

- change: `2026-10-22-client-cockpit` (archived 2026-10-22)

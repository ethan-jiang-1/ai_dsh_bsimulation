# Proposal: 2026-10-22-client-cockpit

> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. “One right-sidebar tab” describes the first cockpit only; the pack
> now registers cockpit, Cases, Process, and 新建推演 tabs plus the Decision
> view. The one-projection/no-write rule survives. See [STATUS.md](../STATUS.md).

## Why

`src/client/README.md` is a P5 placeholder; `docs/design/40` is deferred. The
run contract is now stable through v7, but a human still opens files to see
phase, gaps, scenarios, panel state, pending HITL, or FINAL. The pack has no
client bundle.

## What Changes

- Add `src/cockpit/projection.mjs`: a pure read of a run bundle returning
  `{run_id, run_path, run_type, phase, status, iteration, schema_version,
  basis:{total,gaps,decision_critical}, scenarios, panel:{status,consensus,
  dissent}, pending_hitl, blocked, final:{path,exists}}`.
- Add two host routes owned by the pack: `/bizsim/projection?run=<path>` and
  `/bizsim/final?run=<path>` (text/markdown). The route is the only read path;
  it accepts only a directory with `state.json`/`RUN_RECORD.md`, reads known
  files, and writes nothing.
- Add one client bundle (`src/client/client.js`) and one right-sidebar tab type
  (`BizSim Cockpit`) registered through `ctx.sidebarRightTabs` and the
  `sidebar.right.pane.tab`/`.title` slots. The component reads the session cwd,
  fetches the projection, and links to FINAL. No filesystem scan, no write, no
  shell fork.
- Declare `dsh.client` in `package.json`, add the client bundle export, and
  document the tab in design/40.
- Add a keyless projection test and a client mount smoke (fake loader + Cordis
  ctx) that proves the tab type/body/title registrations.
- No run-contract bump; the projection is read-only and additive.
- 明确不做：no “adjust the Lead” write path, no second state file, no new page
  route, no global DSH change.

## Capabilities

### New Capabilities

- `cockpit`: the host projection and the one client tab.

### Modified Capabilities

- none.

## Impact

- Owner files: new `src/cockpit/projection.mjs`, `src/index.js` route wiring,
  new `src/client/client.js`, `package.json`, `docs/design/40`, tests, probe.
- Compatibility: the projection/route is additive; the client bundle loads only
  when the pack's `dsh.client` is mounted; no writes.
- Acceptance: the projection has the fields, the route returns 404 for a
  non-run path, the tab type/body/title register, and the component fetches only
  the session cwd projection.

## Decomposition

- source_issue: `2026-10-22-client-cockpit`
- change_count: 1
- why_this_many: one new `cockpit` capability; the projection and tab are one
  read contract.
- not_split_because: a projection without a consumer is unverified; a client
  without a projection reads files.
- landing_order: 1/1

## Change Focus

- primary owner: `cockpit`
- seam: UI read path
- bounded question: can a human observe a run without reading files or giving
  the client write access?
- adjacent contracts: I2 (Basis), I3 (HITL), I4 (iteration), I5 (FINAL).
- evidence seam: `tests/lib/cockpit.test.mjs` and `tests/contracts/cockpit-client.test.mjs`.
- not in scope: write actions, a Team board duplicate, a new shell route.
- triggered policies: none: no policy file applies; this is the read-only
  cockpit contract.

## Approval

- approver: user (direct instruction)
- date: 2026-10-23
- decision: approved
- conditions: read-only; no second state source; no vendor edits; follow the
  issue scope and `_backlog/methods/issues-to-openspec.md`.

## Routing

- level: L2
- owner files: `packages/bizsim-pack/src/cockpit/`,
  `packages/bizsim-pack/src/client/`, `packages/bizsim-pack/src/index.js`,
  `packages/bizsim-pack/package.json`, design/40, tests.
- single home: `openspec/specs/cockpit/spec.md`
- discovery entry: `_backlog/issues/2026-10-22-client-cockpit.md`
- earliest capture layer: a keyless projection test

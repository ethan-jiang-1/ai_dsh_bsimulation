# Proposal: 2026-10-23-cockpit-cases-home

## Why

The C2 cockpit is intentionally one-run: the sidebar Brief and the Decision view
read one projection and never scan `runs/`. A user with several cases can only
use the DSH left-sidebar Workspaces list, which shows workspace names but no
BizSim question/phase/readiness. The user asked for a Web cases home. The spike
found the public path: `workspaces.list` (workspace paths), `sessions.create`
(`workspaceId`/`cwd`), and `ctx.get('uiWorkspace').openSession`.

## What Changes

- Add a read-only host route `POST /bizsim/cases` bounded to at most 50 posted
  workspace paths; it validates each path is a run directory, reads
  `state.json`/`RUN.md`/`CURRENT.md`, and returns `slug/path/workspaceId/
  question/phase/updatedAt/ready`; it performs no recursive `runs/` walk and
  writes nothing.
- Add a second `sidebarRightTabs` page type, `BizSim Cases`, separate from the
  cockpit. It lists the run workspaces from the public `workspaces` snapshot,
  joins the host metadata, and shows question/phase/updated/readiness.
- Opening a case calls `ctx.sessions.create({ workspaceId, agentPreset: 'lead' })`
  and then `ctx.get('uiWorkspace').openSession(sessionId)`.
- Keep the cockpit's no-root-scan contract; the new page owns the cross-run read
  and the host projection bounds it. No second state writer.
- Contract tests for the bounded/read-only route, the Cases page registration,
  and the open path; a live screenshot with at least two cases.

明确不做：no client `runs/` scan, no cockpit mode switch, no separate app/shell,
no write path, no vendor edit.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: a Cases page provides the cross-run home without changing the
  one-run cockpit.

## Impact

- Owner files: `packages/bizsim-pack/src/server/` (read route),
  `packages/bizsim-pack/src/client/client.js` (Cases page),
  `tests/contracts/cockpit-client.test.mjs` and a new host-route test,
  `docs/design/40-cockpit.md`, `openspec/specs/cockpit/spec.md`, and evidence.
- Compatibility: the cockpit projection/view/tab and run bundles are unchanged;
  the new page uses public DSH services and a bounded host read.
- Acceptance: live two-case list/open; no root scan; `pnpm verify`,
  `pnpm test`, `pnpm openspec:check` green.

## Decomposition

- source_issue: `2026-10-23-cockpit-cases-home`
- change_count: 1
- why_this_many: one read-only host projection plus one client page type; they
  land together as the cases-home contract.
- not_split_because: the list without the open path is not a home, and the open
  path without the metadata is just the existing Workspaces list.
- landing_order: 6 (post-locale follow-up)

## Change Focus

- primary owner: `cockpit`
- seam: ui
- bounded question: can a user choose among cases from the Web UI without a
  cockpit root scan or a second state writer? yes: host reads the workspace
  paths the client already has, and opens through public session APIs.
- adjacent contracts: `host-boundary` (no import; public services), C2's
  no-root-scan contract
- evidence seam: the DSH `workspaces`/`sessions`/`uiWorkspace` public services;
  a live Cases page
- not in scope: a root scan, a cockpit mode switch, a separate app, case writes,
  vendor edits
- triggered policies: none: no policy triggered; no vendor edit and no second
  state writer

## Approval

- approver: human: repository owner (session instruction, 2026-10-23)
- date: 2026-10-23
- decision: approved
- conditions: host route bounded/read-only; client uses `workspaces` +
  `sessions.create` + `uiWorkspace.openSession`; cockpit no root scan; no vendor
  edit.

## Routing

- level: L3
- owner files: as `## Impact`
- single home: `openspec/specs/cockpit/spec.md`; the host route and client page
  are the carriers
- discovery entry: `_backlog/issues/2026-10-23-cockpit-cases-home.md` → this
  change → the cockpit spec
- earliest capture layer: the host route test and the client page contract test

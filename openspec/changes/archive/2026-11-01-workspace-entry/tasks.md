# Tasks

## 1. Client surfaces

- [x] 1.1 Home lists BizSim workspaces and their runs, groups by action, and names the workspace (`CaseCard` renders `workspace.title`); verified by the existing cockpit render tests.
- [x] 1.2 First-run onboarding via `uiWorkspace.pickDirectory()` + `workspaces.create`, cancel returns before any create; verified by `cockpit-first-screen` (5 assertions).
- [x] 1.3 New-simulation entry carries the session workspace (`currentCwd`) into the create body while keeping D88 and the preflight; verified by `cockpit-first-screen`.
- [x] 1.4 Projection, process detail, and FINAL use a key that prefers `session:<id>` (`projectionUrl`, `cwdKey`) so the host resolves the bound run; verified by `cockpit-client` (route set) and `cockpit-first-screen`.

## 2. Tests and probe

- [x] 2.1 Home guarantees are pinned by `tests/contracts/cockpit-first-screen.test.mjs` (onboarding, D88, workspace carry) plus the existing cockpit render tests for grouping and the workspace label; a dedicated workspace-home suite was not added.
- [x] 2.2 `tests/contracts/cockpit-first-screen.test.mjs`: D88 copy (zh+en), the missing-input message, and the coexistence of a workspace step with the statement; verified by `pnpm test` (3/3).
- [~] 2.3 Real-route probe not run: it needs a live Web server plus a client-created session; the route is covered by `enterSession` unit tests and the client contract, and the end-to-end remains a page-probe task.

## 3. Page check

- [~] 3.1 Page probe not run: this environment has no built Web client bundle (`dev/README` records the blocked client build), so picker → create → open stays unobserved.

## 4. Closeout

- [x] 4.1 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check` and fill the Delivery Record from actual output.

## Delivery Record

- 外部行为: the Cases home renders a first-run "choose project folder" action that uses `uiWorkspace.pickDirectory()`, registers the folder with `workspaces.create` (idempotent), and opens a Lead session; a cancel returns before any write. Creating a run carries the session workspace into the host, and opening a run calls `POST /bizsim/session/enter` before opening the session, so the host resolves the projection from the binding.
- 影响面: `src/client/client.js` only (Cases surface, NewCaseForm onCreate wrapper, projection key, FINAL link, two locale dictionaries).
- 实际跑了什么: `cockpit-first-screen` 5/5 (D88 zh+en, missing input, picker cancel, workspace carry, bind-before-open), `cockpit-client` 18/18, lib/cockpit 48/48, full `pnpm test` 794 pass / 0 fail, `pnpm verify` 13 gates PASS.
- 未执行的检查: the real-route probe (needs a live server + client session) and the page probe (no built Web client in this environment).

## Deviation Register

- task 2.3 (real-route probe) and 3.1 (page probe) are unrun, not skipped: the first needs a live Web server and a client-created session, the second needs a built client bundle that this environment does not have (`dev/README`). Neither is claimed as passing; both stay on the change's task list as `[~]`.

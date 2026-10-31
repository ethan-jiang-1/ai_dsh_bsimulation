# Tasks

## 1. Client surfaces

- [ ] 1.1 Home lists BizSim workspaces and their runs, groups by action, and names the workspace; verified by 4.1. (client.js Cases surface: `CasesTab` around :1660-1790; group helper `groupCases`, rows `CaseCard`)
- [ ] 1.2 First-run onboarding via the DSH picker + `workspaces.create`, cancel writes nothing; verified by 4.2.
- [ ] 1.3 New-simulation entry confirms the workspace, keeps D88 and the preflight, and posts `workspace`; verified by 4.3. (body already forwards any field: `createNewCase` → `JSON.stringify(input)` at :1811; the form must add `workspace` from the surface's session cwd)
- [ ] 1.4 Projection/final calls use `?session=` (client fetch sites: `client.js:642` projection, `:746` process detail, `:909` final link); `useProjection(cwd)` becomes `useProjection(sessionId)` and surfaces pass the session id they already read at `:1263/:1684/:1850`; verified by 4.1.

## 2. Tests and probe

- [ ] 2.1 `tests/lib/cockpit/workspace-home.test.mjs`: grouping, workspace label, empty state, no-latest; verified by `pnpm test`.
- [x] 2.2 `tests/contracts/cockpit-first-screen.test.mjs`: D88 copy (zh+en), the missing-input message, and the coexistence of a workspace step with the statement; verified by `pnpm test` (3/3).
- [ ] 2.3 Real-route probe: create a workspace + session, call `/bizsim/session/enter`, assert the projection resolves the run (moves here from `workspace-session` 3.4); verified by the probe output.

## 3. Page check

- [ ] 3.1 `pnpm test:page:dsh` plus a real Chrome pass over picker → create → open; verified by the probe report.

## 4. Closeout

- [ ] 4.1 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check` and fill the Delivery Record from actual output.

## Delivery Record

- 外部行为: not implemented yet; the change is open.
- 影响面: intended on the client Cases/New surfaces; none landed.
- 实际跑了什么: `npx openspec validate workspace-entry --strict`.
- 未执行的检查: `pnpm verify`, `pnpm test`, page probe.

## Deviation Register

- none: no deviation yet

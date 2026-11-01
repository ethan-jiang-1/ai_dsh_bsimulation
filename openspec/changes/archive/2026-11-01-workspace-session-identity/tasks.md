# Tasks

## 1. Red contract tests

- [x] 1.1 `tests/contracts/cockpit-first-screen.test.mjs`: assert the client
  source does **not** contain `workspaces.create({ path: created.casePath })`;
  assert the create path calls `sessions.create` with the project workspace and
  `fetch('/bizsim/session/enter'` before `openSession`.
- [x] 1.2 `tests/lib/cockpit/cockpit.test.mjs`: `GET /bizsim/workspace`
  returns env, setup record, and null; `POST /bizsim/cases` with a project path
  returns its runs; no root scan.
- [x] 1.3 `tests/lib/cockpit/cockpit-cases.test.mjs`: a project with two runs lists
  both; a registry row whose path is a run is not a project.
- [x] 1.4 `tests/lib/host/host-workspace.test.mjs`: cwd=workspace + binding
  resolves the run; cwd=run is rejected with a migration message; multiple runs
  without binding error.

## 2. Host

- [x] 2.1 `src/host/workspace.mjs`: add `resolveStartupWorkspace({ env, record })`
  (env → record.workspace.path → null); keep `enterSession`.
- [x] 2.2 `src/host/workspace.mjs`: `resolveRunForSession` removes the
  legacy-cwd-is-run branch; returns a migration error when `header.cwd` is a
  run.
- [x] 2.3 `src/cockpit/routes.mjs`: add `GET /bizsim/workspace`; `/bizsim/cases`
  accepts project paths and returns runs.
- [x] 2.4 `src/cockpit/cases.mjs`: read a project path's `runs/`; a run directory
  is never a project row.

## 3. Client

- [x] 3.1 `src/client/client.js`: on first run fetch `/bizsim/workspace`; if a
  path is returned, show the workspace chip; if null, use the DSH picker; a
  cancel writes nothing.
- [x] 3.2 `createNewCase`: create the run under the project, create the session
  on the project workspace, call `POST /bizsim/session/enter { sessionId, run }`,
  then `uiWorkspace.openSession`; remove the run `workspaces.create`.
- [x] 3.3 `openCase`: use the project workspace id from the Cases row; create
  the session there; bind the run; then open.
- [x] 3.4 Cases home: group by project workspace; render runs inside; mark a
  registry row whose path is a run as legacy, never open it as a project.

## 4. Docs and trace

- [x] 4.1 `docs/design/40-cockpit.md`: project workspace home, session on the
  project, bind to the run; remove "registers the workspace (`workspaces.create`)".
- [x] 4.2 `docs/spec-trace.md`: one row per changed requirement with a mechanism
  token.
- [x] 4.3 `docs/decisions.md`: note the 0.3.0 session identity decision (D-line
  or D89 amendment); no compatibility.

## 5. Closeout

- [x] 5.1 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check`; fill the
  Delivery Record from actual output.
- [~] 5.2 Page/session probe: if a built client exists, record header/working
  directory and Cases home; if not, record `[~]` and DO NOT claim page evidence.
- [x] 5.3 Archive with `pnpm openspec:archive workspace-session-identity
  --issue 2026-11-01-plugin-as-product`.

## Delivery Record

- 外部行为: the client now creates/opens the Lead session on the project
  workspace, binds the run through `POST /bizsim/session/enter`, and never
  registers the run as a DSH workspace. Cases reads project workspaces and their
  runs; `GET /bizsim/workspace` returns env / setup record / null. A cwd-is-run
  session is rejected with a migration message.
- 影响面: `src/client/client.js`, `src/cockpit/cases.mjs`,
  `src/cockpit/routes.mjs`, `src/host/workspace.mjs`, `src/index.js`,
  `src/lib/session-log.mjs`, `src/lib/trace.mjs`, `docs/design/40-cockpit.md`,
  `docs/spec-trace.md`, `docs/decisions.md` D90; tests listed below.
- 实际跑了什么: `pnpm test` 795 pass / 0 fail; `pnpm verify` 13 gates PASS;
  `pnpm openspec:check` PASS. Targeted: cockpit-first-screen 5/5,
  cockpit-client 18/18, cockpit-cases 5/5, host-workspace 8/8,
  host-session-link 4/4, host-directory 6/6, trace 16/16, lifecycle 4/4.
- 未执行的检查: the real page/session probe (no built Web client in this
  environment); a real model turn; Desktop; the sandbox write-boundary probe.

## Deviation Register

- page/session probe: not run (no built Web client); the contract/route/host
  tests stand in for the code path, not for page evidence. The Delivery Record
  does not claim page verification.

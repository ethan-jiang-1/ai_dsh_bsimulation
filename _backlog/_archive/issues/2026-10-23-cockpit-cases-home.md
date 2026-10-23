# Issue: Cockpit cases home — choose a case from the Web UI

> 立卡: 2026-10-23 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 否

## 问题与期望结果

The C2 cockpit is intentionally one-run: the sidebar Brief and the Decision view
read one projection and never scan `runs/`. A user with several cases can only
use the DSH left-sidebar Workspaces list, which shows workspace names but no
BizSim question/phase/readiness. The user has asked for a Web cases home.
Expected: a BizSim Cases surface that lists the available case workspaces, shows
the case question/phase, and opens the selected case in a session — without a
root scan in the cockpit and without a second state writer.

## 当前情况

- C2 landed the one-run cockpit and its no-root-scan contract; the cockpit does
  not know about sibling cases.
- Public DSH client services found by the spike:
  - `workspaces.list.getSnapshot()` → `WorkspaceSnapshot.items` is
    `WorkspaceView[]` with `workspaceId`, canonical `path`, `title`,
    `sessionIds`, `createdAt`, `updatedAt`.
  - `sessions.create({ workspaceId, cwd, agentPreset })` → `SessionId`; the
    host reuses a named blank session or creates one.
  - `ctx.get('uiWorkspace')` → `openSession(id)`, `openWorkspace(id, before)`,
    `startSession(workspaceId?)`.
  - `ui-sidebar` itself uses `uiWorkspace.startSession` for its New Session
    button, so this is a supported navigation path.
- The pack host already has a read-only projection route pattern; it can add a
  bounded cases route that reads only the workspace paths the client sends.
- The left-sidebar Workspaces list remains the zero-code fallback.

## 方案与取舍

| Option | Verdict | Why |
|---|---|---|
| Reuse the DSH Workspaces list only | fallback | zero code, but no BizSim question/phase/readiness; the user must open each case to know what it is |
| A separate cases app/page outside DSH | rejected | a second shell; breaks DSH-first and the sidebar/tab model |
| A client root scan of `runs/` | rejected | the C2 contract forbids it; the browser has no root authority |
| Host cases projection + a client Cases page | chosen | a bounded host read of the workspace paths the client already has; one-click open through public `sessions.create` + `uiWorkspace.openSession` |
| Reuse the cockpit page with a mode switch | rejected | mixes the one-run cockpit with a cross-run list; a separate page type keeps the C2 contract clear |

Design sketch:

- The client injects `workspaces` and reads the workspace snapshot; the Cases
  page sends at most 50 workspace `path`s to the host.
- The host route (e.g. `POST /bizsim/cases`) validates each path is a run
  directory, reads `state.json`/`RUN.md`/`CURRENT.md`, and returns
  `{ slug, path, workspaceId, question, phase, updatedAt, ready }`; it performs
  no recursive `runs/` walk and writes nothing.
- The Cases page is a second `sidebarRightTabs` page type (`BizSim Cases`),
  separate from the cockpit. It lists cases with question/phase/updated and an
  Open action.
- Open calls `ctx.sessions.create({ workspaceId, agentPreset: 'lead' })`, then
  `ctx.get('uiWorkspace').openSession(sessionId)`. A user can also use the
  existing Workspaces list.
- The cockpit keeps its no-root-scan contract; the new page owns the cross-run
  read and the host projection bounds it.

## 验收标准

- The Cases page lists the DSH workspaces that are run bundles, with question,
  phase, updated, and readiness; non-run workspaces are clearly marked or
  filtered.
- Open creates or reuses a session in that workspace and selects it; the
  existing session remains untouched.
- No client `runs/` scan; the host route reads only the posted bounded paths and
  writes nothing; the cockpit projection is unchanged.
- A live screenshot shows the Cases page with at least two cases and a selected
  case; the contract test covers the host route's bounded/read-only shape and
  the client's `sessions.create` + `openSession` path.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; change archived;
  T-013 resolved.

## Change map

- change_count: 1
- changes: `2026-10-23-cockpit-cases-home`
- why_this_many: one new read-only host projection plus one client page type;
  they land together as the cases-home contract.
- not_split_because: the list without the open path is not a home, and the open
  path without the metadata is just the existing Workspaces list.
- landing_order: 6 (post-locale follow-up)

## 落地关联

- change: `2026-10-23-cockpit-cases-home` (archived 2026-10-23)
- verification: host route tests 4/4; client contract 5/5; `pnpm test` 330/330; `pnpm verify` 9/9; live 1280 list (two registered cases + 9 non-run), readiness, and Open -> new `BizSim Lead` session at `sample-4`; 0 console errors.
- boundary: the list is the DSH workspace registry filtered to run bundles; a new case must be registered or opened once. `case-acme-ai-cost` was not in the registry and is therefore absent; no root scan.
- triggers: T-013 resolved; T-004 continues; T-001/T-003/T-005..T-014 stayed active.

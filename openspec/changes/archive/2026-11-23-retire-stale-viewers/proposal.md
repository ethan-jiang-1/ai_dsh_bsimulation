# Proposal: retire-stale-viewers

## Why

`case-view-transient` made new Cases viewers non-members of the workspace, but it
did not clean viewers created before that change. DSH's blank-session reuse selects
a workspace member by `summary.blank && summary.cwd === workspace.path`, and reuse
never starts a turn, so a pre-fix blank viewer is selected **every** time, not once.
The no-case state is unreachable on any workspace that already has one
([BUG-223](../../../../_backlog/_archive/bugs/BUG-223-stale-blank-viewer-reuse.md); J12 fails
on `runtime/e2e-operator/project` with a viewer created five minutes before the
previous fix).

## 可观察断言

- 入口: 在 Cases 页打开一个已有旧 viewer 的案件，再点「新会话」。
- 看到: Cockpit 是 no-case 空态，`/bizsim/projection?session=<new>` 是 404
  `no-run`；旧 blank viewer（属于该 case 或同一 workspace 的另一个 run）已归档，
  各 run 的 owner 空白会话和 `state.session_id` 都不变。
- 反例: 让 host 忽略 `candidates`（旧 viewer 仍在复用集合里），J12 与
  “retires a prior blank viewer” 用例转红；把 owner 会话也归档，
  “leaves the owner session” 用例转红。

## What Changes

- The Cases open flow offers the workspace's blank member sessions
  (`candidates`) in the existing `POST /bizsim/session/enter` view call. The
  candidate predicate is exactly DSH's reuse predicate, so the cleanup target set
  matches the reuse target set.
- `enterSession` retires a candidate when it is still blank (no `turn/start`, no
  real user message), it is a member of this workspace, its last
  `working-directory/change` is a run under this workspace, and the bound run's
  recorded owner is not the candidate. Retirement is
  `workspaceRegistry.archiveSession`; it happens after the view binding, under a
  2 s budget with a 500 ms per-read timeout, so a cleanup failure or a slow log
  cannot break the read-only case view. The candidate array is capped at 200.
- 明确不做：no `vendor/dsh` edit, no new route, no session-log deletion, no
  retirement of the owner's blank draft, no change to DSH's blank-reuse predicate
  (the upstream semantic remains `issues/2026-11-22-dsh-blank-session-reuse`).

## Capabilities

### New Capabilities

- none: `cockpit` owns the Cases open behavior.

### Modified Capabilities

- `cockpit`: a read-only case open retires prior blank workspace viewers for that
  case while leaving the run owner untouched.

## Impact

- Owner files: `packages/bizsim-pack/src/host/workspace.mjs`,
  `packages/bizsim-pack/src/client/surfaces/actions.mjs`,
  `packages/bizsim-pack/src/client/client.js`,
  `tests/lib/host/host-workspace.spec.mjs`,
  `tests/contracts/cockpit-client.spec.mjs`, `docs/spec-trace.md`
- Compatibility: explicit bind is unchanged; the owner's blank session stays
  reusable; legacy cwd-is-run still refuses; a view open still reads the case when
  retirement fails or finds nothing; `state.session_id` is never rewritten.
- Acceptance: the host and client regressions go red before the change; the fixture
  workspace's three pre-fix viewers are archived by a real Cases open and stay out
  of the reuse set; the J12 page assertion is unexecuted because the probe cannot
  drive the current New session control (recorded in the Delivery Record).

## Decomposition

- source_issue: `BUG-223-stale-blank-viewer-reuse`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract family — a blank session that only carries a
  read-only view binding must not survive as a reusable workspace blank, while the
  run owner's blank session must.
- not_split_because: the client candidate set is the exact reuse predicate and the
  host is the only side that can read `state.session_id`; splitting them leaves the
  owner guard or the candidate set unverified.
- landing_order: 1/1.

## Change Focus

- primary owner: the `enterSession` view path and the Cases open request
- seam: state
- bounded question: can a read-only view binding be retired without touching the
  run owner, the case, or the workspace accounting?
- adjacent contracts: blank-session reuse, workspace membership, `state.session_id`
  ownership, the no-run projection, `mode: view` readability.
- evidence seam: the client's candidate set (the same blank/member predicate DSH
  reuses) and the host's archived-id list.
- not in scope: DSH's blank predicate, session deletion, owner drafts, the bind
  path, or a second route.
- triggered policies: none: the cockpit contract is the change; no cross-cutting
  policy changes.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the view-binding path (`enterSession`) plus its Cases open request
- discovery entry: Cases page open
- earliest capture layer: the client's blank-member candidate list

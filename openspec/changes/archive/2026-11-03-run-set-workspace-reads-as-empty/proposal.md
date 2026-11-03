# Proposal: run-set-workspace-reads-as-empty

## Why

DSH registers any existing directory as a workspace and knows nothing about our
`<project>/runs/` layout. A user can therefore open a session **on the case
directory**. The read route resolves `<runSet>/runs`, finds nothing, and answers
`no-run`; the panel says "this session has no case open yet" while the cases sit
one directory up. The CLI now refuses that input, but the host edge is the door a
real user actually walks through.

## What Changes

- The read routes (`/bizsim/projection`, `/bizsim/final`) answer
  `run-set-as-workspace` with the parent `workspace` when `?run=` is a case
  directory rather than a project.
- The client classifies that code as `run-set` and renders, in all three panels, a
  dedicated state naming the case directory and the project to open.
- The empty-state requirement gains the third code and its scenario.
- 明确不做：不改 DSH 的 workspace 注册行为（vendor 只读，且它没有这个概念），
  不自动把会话改绑到父目录，不改 `no-run`/`not-a-run` 的既有语义。

## Capabilities

### New Capabilities

- none: `cockpit` owns the read routes and the panel states.

### Modified Capabilities

- `cockpit`: the empty-state requirement gains a third code and the matching
  client state.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/routes.mjs`,
  `packages/bizsim-pack/src/client/parts/{10,11}-dictionaries-*.js`,
  `.../40-helpers.js`, `.../50-surfaces-brief.js`, `.../53-surfaces-process.js`,
  `src/client/client.js` (generated), `tests/lib/cockpit/cockpit-cases.test.mjs`,
  `tests/contracts/cockpit-client.test.mjs`, `docs/spec-trace.md`.
- Compatibility: a session opened on the case directory now says so; a bound run,
  a no-run session and a `not-a-run` path behave as before.
- Acceptance: the route code, the classifier and the three panel branches are
  tested; `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Decomposition

- source_issue: `2026-11-03-run-set-workspace-reads-as-empty`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one refusal code, its client state, and the copy for it.
- not_split_because: a code the client does not render is the same lie in a new
  place; the two halves are one statement.
- landing_order: run-set-workspace-reads-as-empty

## Change Focus

- primary owner: `openspec/specs/cockpit/spec.md`
- seam: ui
- bounded question: what does the panel say when the session's workspace is the
  case directory?
- adjacent contracts: `deployment` (workspace resolution), `run-protocol` (a run
  is not a workspace)
- evidence seam: `tests/lib/cockpit/cockpit-cases.test.mjs` (the code and the
  parent) and `tests/contracts/cockpit-client.test.mjs` (the classifier and the
  three panel branches)
- not in scope: DSH workspace registration, rebinding a session automatically
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/cockpit/spec.md`
- discovery entry: `docs/design/40-cockpit.md` (surfaces and states)
- earliest capture layer: the panel a user sees after opening the case directory

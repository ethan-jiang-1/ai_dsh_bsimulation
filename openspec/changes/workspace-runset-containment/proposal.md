# Proposal: workspace-runset-containment

## Why

A workspace whose `runs/` is a symbolic link escapes the project: `bsim init`
writes `case-<slug>` through the link, `POST /bizsim/cases/new` creates a case
outside, `POST /bizsim/run-settings` writes `_run-settings.json` outside, and
`POST /bizsim/cases` lists runs from the link target
([BUG-193](../../../_backlog/bugs/BUG-193-workspace-runs-symlink-escape.md)).
`assertWorkspace` canonicalizes and checks only the workspace root; every
consumer then builds `path.join(workspace, 'runs')` itself — fourteen copies of
the same fact — so none of them can tell a real directory from a link. The
single-layout invariant (`<workspace>/runs/case-<slug>` is the product state) is
silently false, and a link to the DSH home or the pack root would bypass the
protected-root refusal that only sees the workspace root.

## 可观察断言

- 入口: `bsim init --workspace <ws> --slug symlink-write --bp <bp> --type quick_review`
  with `<ws>/runs` a symlink to a directory outside `<ws>`.
- 看到: the command exits non-zero, the refusal names `<ws>/runs` and its target,
  and the outside directory receives no case; the same refusal reaches
  `bsim adopt`, the new-case route, the settings route, and the cases read route
  (400 with a readable code).
- 反例: delete the symlink refusal in `runSetDir`; the CLI case
  `a symlinked runs directory is refused before the first write` goes red and the
  outside directory receives `case-symlink-write`.

## What Changes

- One `runSetDir(workspace)` resolver in `lib/workspace.mjs`: absent `runs` is
  allowed (created on demand), a directory is allowed, a symlink or a
  non-directory is refused with the link and target named.
- `assertWorkspace`, `workspaceOfInput`, `resolveTarget`, `ensureRunsDir`,
  `runSettingsPath`, `readWorkspace`, and `bsim adopt` go through it; the
  fourteen hand-built `path.join(…, 'runs')` consumers stop owning the rule.
- The cases read route refuses a posted workspace whose `runs` is a link with a
  400 instead of listing runs from outside.
- 明确不做：no canonicalize-and-continue (a second layout), no client copy change,
  no Windows-specific branch, no change to case-internal reads (BUG-192/198).

## Capabilities

### New Capabilities

- none: `deployment` already owns workspace resolution and the run-set refusal.

### Modified Capabilities

- `deployment`: the resolver and the write refusal additionally require the run
  set to be a real directory inside the workspace, and name the host cases read
  among the resolver's consumers.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/workspace.mjs`,
  `packages/bizsim-pack/src/lib/case-create.mjs`,
  `packages/bizsim-pack/src/lib/run-settings.mjs`,
  `packages/bizsim-pack/src/cockpit/cases.mjs`,
  `packages/bizsim-pack/src/cockpit/routes.mjs`,
  `packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`,
  `openspec/specs/deployment/spec.md`, `docs/spec-trace.md`,
  `checks/test/suite-census.json`, the four test files below.
- Compatibility: a workspace that relied on a symlinked `runs` now fails closed
  with an actionable message; no other workspace changes. The cases read route
  answers 400 instead of returning rows read through the link.
- Acceptance: the four entries refuse; ordinary workspaces, an absent `runs`,
  and the run-set/pack/home refusals keep their behavior; the named CLI case is
  red before and green after; `prove-red` shows RED then GREEN.

## Decomposition

- source_issue: `BUG-193-workspace-runs-symlink-escape`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract family: the run set is a real directory inside the
  workspace, and one resolver owns the path.
- not_split_because: every consumer reads the same `runs` segment; splitting the
  write and read halves would leave the same fact owned twice.
- landing_order: 1/1.

## Change Focus

- primary owner: `lib/workspace.mjs` `runSetDir`
- seam: state
- bounded question: when is `<workspace>/runs` a legal run set, and who answers it?
- adjacent contracts: the run-set refusal; the protected-root refusal; the cases
  read route's payload validation.
- evidence seam: the real `bsim init` CLI and the registered cockpit routes.
- not in scope: case-internal read containment (BUG-192/198), read-failure
  attribution (BUG-194/195), the client's generic HTTP failure copy.
- triggered policies: none: no cross-cutting policy changes this fix

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `runSetDir` in `lib/workspace.mjs`
- discovery entry: `bsim init` and `POST /bizsim/cases`
- earliest capture layer: the workspace resolver

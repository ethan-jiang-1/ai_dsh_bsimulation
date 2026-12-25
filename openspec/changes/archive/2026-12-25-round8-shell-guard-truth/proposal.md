# Proposal: round8-shell-guard-truth

## Why

Round 8 hunting (`BUG-1153..1160`) found eight verified host-fence defects: ANSI-C heredoc delimiters (`sh <<$'EOF'`) hide a body, a heredoc marker inside a comment desynchronises the heredoc reader, a space-padded `<<-` delimiter ends a body early, the role guard ignores command-substitution bodies / awk-print / `find -delete` / curl-wget output flags / `~` expansion, the persisted `bound` branch accepts cross-workspace and symlinked runs, and `resolveTarget` classifies a both-run-set-and-workspace directory as a run set.

## 可观察断言

- 入口: `evaluateHostToolGuard`, `answersWriteDecision` (bash), `shellHeredocParts` / `shellWriteTargets` and `resolveRunForSession` / `resolveSessionRun` / `resolveTarget`.
- 看到: the guard and the heredoc reader read the command the way bash does; a Lead role-owned write through each shape is denied; a dormant persisted binding outside its session workspace resolves nothing.
- 反例: reverting any single fix turns its named test in `tests/hitl/round8-shell-guard.spec.ts` red.

## What Changes

- `packages/bizsim-pack/src/lib/shell.ts`: `shellHeredocParts` now derives bodies from the `shellStatements` tokenizer (comments, ANSI-C quotes, `<<-` rules); add `shellSubstitutionBodies` and recurse in `shellWriteTargetsFrom`; tilde expansion in `resolve`; writer models for curl/wget output flags, `find -delete` and inline awk print redirection; helpers extracted to keep complexity under budget.
- `packages/bizsim-pack/src/host/workspace.ts`: the `bound` branch now requires the bound run to be inside the session workspace and not a symlink.
- `packages/bizsim-pack/src/lib/workspace.ts`: `resolveTarget` keeps a both-qualifying directory as a workspace.
- `tests/hitl/round8-shell-guard.spec.ts`.
- 明确不做：不改 `vendor/dsh/`，不改 preset 权限表。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/lib/workspace.ts`, `tests/hitl/round8-shell-guard.spec.ts`
- Compatibility: stricter guard denies more real writes; valid same-workspace bindings and ordinary heredoc bodies stay accepted.
- Acceptance: `tests/hitl/round8-shell-guard.spec.ts`, `tests/hitl/*` shell/egress suites, `tests/lib/host/host-workspace.spec.ts`, `pnpm verify:fast`, per-card `pnpm backlog:prove-red`.

## Decomposition

- source_issue: `BUG-1153-shell-heredoc-ansi-c-delimiter-bypass`
- change_count: 1
- this_change: none
- carried_issues: `BUG-1154-shell-heredoc-comment-marker-desync`, `BUG-1155-shell-heredoc-dash-delimiter-trim`, `BUG-1156-role-command-substitution-write-bypass`, `BUG-1157-role-unmodelled-writers-awk-find-curl`, `BUG-1158-role-tilde-expansion-write-bypass`, `BUG-1159-host-persisted-bound-cross-workspace`, `BUG-1160-workspace-resolve-target-both-runset`
- why_this_many: All eight cards are one contract family — the host-side shell-guard / session-boundary fences must read shell grammar and workspace identity the same way the host does.
- not_split_because: One shell grammar reader plus the host workspace resolver; splitting would separate the write-target and the same-session containment halves of one fence.
- landing_order: 4 of 9 in the Round 8 bug-fix wave.

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/shell.ts`
- seam: protocol
- bounded question: Does the host shell fence read heredocs/substitutions/writer forms like bash, and does session-bound run resolution stay inside its workspace?
- adjacent contracts: `platform/host-boundary`, `platform/deployment`
- evidence seam: `tests/hitl/round8-shell-guard.spec.ts`
- not in scope: `vendor/dsh/`, preset permission tables
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/round8-shell-guard-truth/`
- discovery entry: `_backlog/bugs/BUG-1153..1160`
- earliest capture layer: in-process shell/guard specs (`tests/hitl/`)

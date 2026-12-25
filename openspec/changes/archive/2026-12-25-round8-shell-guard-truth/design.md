# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1153` | `sh <<$'EOF'` ANSI-C delimiter | body unread; guard allows write to state.json | `tests/hitl/round8-shell-guard.spec.ts` :: `ANSI-C heredoc delimiters do not hide the body from shellHeredocParts` |
| `BUG-1154` | heredoc marker inside a comment | heredoc parts desync; real body's `$(...)` write skipped | `tests/hitl/round8-shell-guard.spec.ts` :: `a heredoc marker inside a comment does not desynchronise shellHeredocParts` |
| `BUG-1155` | space-padded `EOF` line under `<<-` | body ends early; command substitution dropped | `tests/hitl/round8-shell-guard.spec.ts` :: `shellHeredocParts does not trim a space-padded <<- delimiter line` |
| `BUG-1156` | `echo $(echo pwned > pev/a/iter-1/VALIDATE.md)` | role guard never scans substitution body | `tests/hitl/round8-shell-guard.spec.ts` :: `role guard scans command-substitution bodies for Lead-owned writes` |
| `BUG-1157` | awk print redirect / `find -delete` / `curl -o` / `wget -O` | role guard has no writer model | `tests/hitl/round8-shell-guard.spec.ts` :: `role guard models awk print redirection, find -delete and curl/wget output flags` |
| `BUG-1158` | `~/…/panel/verdicts/y.json` | `~` not expanded before the case check | `tests/hitl/round8-shell-guard.spec.ts` :: `role guard sees a tilde-expanded Lead write inside the case` |
| `BUG-1159` | dormant persisted bound cwd outside `header.cwd` (or symlink) | `resolveSessionRun` returns the foreign run | `tests/hitl/round8-shell-guard.spec.ts` :: `resolveRunForSession rejects a persisted bound run outside the session workspace` |
| `BUG-1160` | directory qualifies as both run set and workspace | `resolveTarget` returns `kind:'runSet'` | `tests/hitl/round8-shell-guard.spec.ts` :: `resolveTarget keeps a directory that is both a run set and a workspace as workspace` |

## Context

- Host fence plane: `lib/shell.ts` (tokenizer, heredoc reader, write-target reader), `hitl/role-guard.ts` (Lead role fence), `host/workspace.ts` (session run resolution), `lib/workspace.ts` (workspace/run-set classifier).
- `shellStatements` is the canonical tokenizer and already handles comments/quotes/ANSI-C; `shellHeredocParts` was a second parser and drifted from it.
- Checked rejected: none: no active route for these fence fixes.

## Goals / Non-Goals

- Make heredoc parts come from the canonical tokenizer; scan command-substitution bodies; model missing writer forms; expand `~`; contain persisted bound runs; keep both-qualifying directories workspaces.
- Non-goal: touching `vendor/dsh/` or role preset tables.

## Decisions

- `shellStatements` gains an optional `onHeredoc` callback; `shellHeredocParts` collects from it. HeredocMarker carries the quoted flag from the tokenizer.
- `shellSubstitutionBodies` extracts `$()`/backtick/process-substitution bodies with quote awareness; `shellWriteTargetsFrom` recurses into them.
- `resolve` applies `expandHome` after variable expansion.
- New helper-level writer models: output-flag targets for curl/wget, `find -delete` literal name targets, inline awk print-redirect quoted path literals; helpers keep `appendStatementTargets` under the complexity ceiling.
- `resolveRunForSession` reads workspace first, then validates `bound` with `lstat` symlink check + `runInsideWorkspace`.
- `resolveTarget` requires `qualifiesAsRunSet && !qualifiesAsWorkspace` for the runSet branch.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `shellHeredocParts` | no heredoc → [] | malformed delimiter → no body | quoted delimiter no expansion | ANSI-C/`<<-` handled | same | pure |
| `shellWriteTargetsFrom` | no write → [] | unresolved → fail closed | legacy writer forms | substitution/awk/find/curl | same | pure |
| `resolveRunForSession(bound)` | no bound → normal path | missing → is gone | bare bound → contained | symlink → refused | same | pure |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `resolveRunForSession` bound | lstat symlink refused | isRunDir false → is gone |
| `shellWriteTargetsFrom` | score from resolved path | unreadable script → unresolved |

## Alternatives

- Promote to openspec/rejected/: no (local fence fixes)

## Risks / Trade-offs

- Stricter scanning can catch more benign substitution bodies as write targets; the role guard only denies worker-owned/VALIDATE/FINAL paths.
- Complexity ceiling forced helper extraction (gate complexity budget 40).

## Migration Plan

none

# Design

## Context

- Checked rejected: R-001 (no `vendor/dsh` edits), R-019 (sole `state.json` writer `bsim`), R-023 (`human/ANSWERS.json` human ownership), R-029 (restricted egress fence).

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-796 | `tar -xzf`/`unzip`/`patch`/`git apply`/`rsync`/`cpio`/`7z` targeting a case | Mutates protected files without naming them on CLI | `tests/hitl/write-fence-matrix.spec.ts :: archive and patch commands whose effect targets are not named on the command line are denied inside a case` |
| BUG-797 | `awk`/`sort`/`cut`/`uniq`/`column`/`tac`/`nl`/`fold`/`tr`/`base64`/`which`/`type` on protected files | Denied as protected writes | `tests/hitl/egress.spec.ts :: common read-only text commands are allowed on protected case files` |
| BUG-800 | `write`/`edit`/`multi_edit`/`apply_patch` targeting protected name at workspace cwd or `../` escape | Allowed outside case while bash denies | `tests/hitl/write-fence-matrix.spec.ts :: a protected name resolved outside every case (workspace cwd or ../ escape) is denied for every write tool and for bash` |
| BUG-801 | Host-marked `mode:"view"` session invoked via `write`/`edit`/`apply_patch`/`bash`/`present` | Modifies case files despite composer lock | `tests/lib/host/host-role-guards.spec.ts :: a host-marked view session cannot write case files through any write tool or shell` |
| BUG-807 | `$(./bin/bsim ...)`, `` `...` ``, `bash -c`, `if...then` wrapping read-only commands | Outer statement misclassified as unknown write | `tests/hitl/write-fence-matrix.spec.ts :: a command substitution around a read-only bsim or cat invocation is allowed, while a write inside a substitution is still denied` |
| BUG-808 | Inline interpreter string concat or `$n.json` / `${n}te.json` in `>`, `tee`, `sed -i`, `mkfifo` | Bypasses literal substring fence to write `state.json` etc. | `tests/hitl/write-fence-matrix.spec.ts :: runtime-constructed paths cannot write state.json, CURRENT.md, RUN_RECORD.md, or bin/bsim` |

## Goals / Non-Goals

- Goal: Close all 6 write-fence gaps and false-positives in one cohesive pass through `shell.ts`, `egress.ts`, and `role-guard.ts`.
- Non-Goal: Replace shell compliance fencing with an OS sandbox (`T-032` deferred) or relax inline interpreter read denial (`egress.spec.ts`).

## Decisions

1. **View-session fail-closed (`BUG-801`)**: Check `isHostViewSession(ctx, meta.sessionId)` early in `evaluateGuardedInvocation` (`role-guard.ts`) to deny write tools, shell tools, `present`, and `ask_user_question` while keeping read/glob/grep allowed.
2. **Location-independent protected-name check (`BUG-800`)**: Whenever `dirs.length > 0`, `answersWriteDecision` rejects structured write tools targeting any protected relative path suffix even outside a case directory, and `evaluateLeadBoundary` rejects `deliverables/FINAL*`, `VALIDATE.md`, and `panel/verdicts/*.json` outside cases.
3. **Archive/patch directory containment (`BUG-796`)**: `archivePatchMutatesCase` checks non-read-only `tar`/`bsdtar`/`gtar`/`unzip`/`7z`/`cpio`/`pax`/`patch`/`rsync`/`git` mutations whose target directory overlaps or encloses any case in scope, while keeping list/dry-run/check flags and `work/` archive creation allowed.
4. **Substitution & control-flow sanitization (`BUG-807`)**: Quote-aware `scanNestedSubstitutions` evaluates `$(...)`, backticks, and `<(...)` recursively and replaces verified-safe spans with `$__SUB__` before outer statement classification; `wrappedShellScript` replaces verified-safe `-c` script strings with `__SCRIPT__`; `unwrapStatementHead` skips shell control keywords (`if`, `elif`, `then`, `else`, `do`, `while`, `until`, `!`).
5. **Read-only text commands (`BUG-797`)**: Expand `READ_ONLY_COMMANDS` with standard read-only text filters and guard `awk` (`-i`/`system(`/`print >`) and `sort` (`-o`/`--output`).
6. **Runtime-constructed writes (`BUG-808`)**: Fail closed on inline/heredoc interpreter scripts with write/fs primitives inside governed workspaces, add `mkfifo`/`mknod` to writer/destructive sets, inspect `sed -i` / `tee` / `outputTargetOf` in `writesUnresolvableTarget`, and match suffix/extension fragments in `namesProtectedFragment` unless grounded in a safe non-protected subdirectory without `..`.

## Alternatives

- Promote to openspec/rejected/: no (reuses existing ctx.tools.guard compliance-fence architecture without introducing a rejected route)

## Risks / Trade-offs

- Inline scripts with write primitives inside governed workspaces are denied by default; agents should use structured `write`/`edit` tools on `work/`/`basis/`/`assessment/`/`scenarios/`/`deliverables/` instead.

## Migration Plan

- none

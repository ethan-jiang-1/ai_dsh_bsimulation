# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-519 | `research/plan.json` has `status: approved` with non-array or `[null]` `urls` | `webEgressDecision` throws `TypeError` out of `tools/pre-execute` instead of returning `{ kind: 'deny' }` | `tests/hitl/egress.spec.mjs :: webEgressDecision fails closed without throwing on non-array or null-entry plan.urls and tools/pre-execute catches exceptions` |
| BUG-520 | `bash` runs `echo {} > human/./ANSWERS.json`, `ln -sf`, or `python3 -c open(...)` | `answersWriteDecision` returns `null`, forging `human/ANSWERS.json` | `tests/hitl/hitl.spec.mjs :: answersWriteDecision blocks shell path variants, symlinks, and python/dd/node mutations on human/ANSWERS.json while allowing reads` |
| BUG-521 | Restricted run writes `bin/bsim*` via `write`/`edit` then executes `./bin/bsim` / `node ./bin/bsim.mjs` | Arbitrary code execution bypasses `shellEgressDecision` | `tests/hitl/egress.spec.mjs :: restricted run blocks Lead writes to bin-bsim wrappers and shellEgressDecision denies tampered case CLI wrappers` |
| BUG-538 | Session `workingDirectory` is workspace `<ws>`, `write` passes `runs/case-a/human/ANSWERS.json` | `answersWriteDecision` resolves relative to `runDir` and returns `null`, letting `tool-fs` overwrite `ANSWERS.json` | `tests/hitl/hitl.spec.mjs :: tools/pre-execute blocks relative runs/<case>/human/ANSWERS.json writes when DSH workingDirectory is still workspace root` |
| BUG-540 | Restricted run has `workingDirectory` at `<ws>` and `bash` runs `./bin/bsim` omitting `args.workdir` | `shellEgressDecision` skips cwd check and runs `<ws>/bin/bsim` | `tests/hitl/egress.spec.mjs :: shellEgressDecision denies restricted shell CLI calls when omitted workdir leaves session cwd at workspace root` |

## Context

- Plane: deterministic software plane (`packages/bizsim-pack/src/index.js` + `packages/bizsim-pack/src/hitl/egress.mjs` + `packages/bizsim-pack/src/lib/init.mjs`).
- Checked rejected: `R-020`, `R-023`, `R-024`, `R-029`, `R-007` (`openspec/rejected/run.md`, `openspec/rejected/platform.md`, `openspec/rejected/artifacts.md`). None prohibit tightening `tools/pre-execute` fail-closed guards; `R-007` specifically requires resolving session cwd via `ctx.workingDirectory.get(session)` -> `session.header.cwd` rather than `process.cwd()`.

## Goals / Non-Goals

- Goals:
  - Fail closed without throwing on malformed `research/plan.json` `urls` or unexpected guard exceptions inside `tools/pre-execute`.
  - Use DSH's actual session `workingDirectory` (`cwd`) as the base for relative file-write paths and omitted `args.workdir` checks.
  - Protect both `human/ANSWERS.json` and case CLI wrappers (`bin/bsim*`) from agent writes/symlinks/script mutations, and verify case CLI wrapper integrity in `shellEgressDecision` before allowing execution on restricted runs.
- Non-Goals:
  - Do not touch `vendor/dsh/` (`R-001`).
  - Do not change post-hoc session log scanning (`BUG-522` in `src/lib/gates/pev.mjs`).

## Decisions

1. **Unified session cwd resolution (`effectiveWorkingDirOf`)**: `src/index.js` resolves `ctx.get('workingDirectory')?.get(agent?.session)` (falling back to `agent?.session?.header?.cwd` then `runDir`) and passes `{ cwd }` to both `answersWriteDecision` and `shellEgressDecision`. Direct library calls without `{ cwd }` preserve backward-compatible `cwd = runDir` default for existing unit callers.
2. **Fail-closed `tools/pre-execute` wrapper**: wrap the `answersWriteDecision` / `shellEgressDecision` / `webEgressDecision` dispatch in `try/catch`, emitting `bizsim:egress` warning and returning `{ kind: 'deny', reason: ... }` on unexpected errors.
3. **Canonical wrapper integrity check**: export `RUN_CLI_SCRIPT` from `packages/bizsim-pack/src/lib/init.mjs` (deleting the unshared literal copy) and compare `bin/bsim` and `bin/bsim.mjs` via `assertContainedPath(..., { rejectSymlinks: true })` + `caseFiles(runDir).read(...)` against `RUN_CLI_SCRIPT` and `scaffold/templates/run/bin/bsim.mjs` before allowing `./bin/bsim` or `node ./bin/bsim.mjs` on restricted runs.
4. **Shell protected-target normalization**: normalize `./`, `//`, and `\` segments in shell commands and deny any command mentioning `answers.json` (case-insensitive) unless it matches a strict single-command read-only inspection without redirection/chaining/scripting; similarly deny shell mutations/redirects/links/interpreters targeting `bin/bsim*`.

## Alternatives

- Patching regexes per tool (`ln` today, `python3` tomorrow) without normalizing path separators/dot-segments or checking `cwd`: rejected locally because it leaves the exact same bypass class open for the next command/cwd combination.
- Promote to openspec/rejected/: no (local guard implementation tightening existing `R-023`/`R-029` enforcement; no new architectural seam or trap)

## Risks / Trade-offs

- Older migrated/legacy cases with customized `bin/bsim` wrappers on restricted runs will need `bsim migrate-case` or `node <packRoot>/scripts/bsim/cli.mjs` / `bsim` on `PATH`; both remain explicitly allowed.

## Migration Plan

none

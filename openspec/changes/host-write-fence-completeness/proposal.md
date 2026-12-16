# Proposal: host-write-fence-completeness

## Why

Six live bugs broke the single `ctx.tools.guard()` write-fence boundary from both sides (false-negative bypasses and false-positive read denials):
- `BUG-796` (P0): Archive/patch/tree-sync commands (`tar -x`, `unzip`, `patch`, `git apply`, `rsync`, `cpio`, `7z`, `bsdtar`, `git stash pop`) determine effect targets from archive/patch contents rather than command-line operands, letting agents overwrite `human/ANSWERS.json`, `decisions/DECISIONS.md`, and `state.json`.
- `BUG-797` (P1): Common read-only text commands (`awk`, `sort`, `cut`, `uniq`, `column`, `tac`, `nl`, `fold`, `tr`, `base64`, `comm`, `which`, `type`) were missing from `READ_ONLY_COMMANDS` and denied as protected writes.
- `BUG-800` (P1): Structured write tools (`write`, `edit`, `multi_edit`, `apply_patch`, `str_replace_editor`) allowed protected artifact names (`state.json`, `CURRENT.md`, `RUN_RECORD.md`, `human/**`, `decisions/**`, `deliverables/FINAL.md`) whenever resolved outside a case (workspace cwd or `../` escape), whereas `bash` denied them.
- `BUG-801` (P1): Host-marked `mode:"view"` sessions were only locked in the browser composer and hidden from typed tools, while `evaluateGuardedInvocation` allowed direct `write`/`edit`/`apply_patch`/`bash`/`present` execution.
- `BUG-807` (P1): Shell command substitutions (`$(...)`, backticks), `bash -c '...'`, and `if ...; then ...; fi` control blocks leaked inner protected tokens or control keywords as unknown command heads, denying read-only `./bin/bsim status .` / `cat state.json`.
- `BUG-808` (P0): Runtime-constructed shell paths (`python3 -c`, `node -e`, `perl -e` string concatenation and `$n.json` / `${n}te.json` variables with `>`, `tee`, `sed -i`, `mkfifo`) evaded literal substring matching in `egress.ts`.

Contract: `platform/host-boundary::The host half enforces egress, role isolation, and ParseGap fences monotonically via ctx.tools.guard()`.

## 可观察断言

- 入口: Host `ctx.tools.guard()` (`evaluateHostToolGuard` / `answersWriteDecision` in `packages/bizsim-pack/src/hitl/{role-guard,egress}.ts` + `src/lib/shell.ts`).
- 看到: View sessions fail closed on all write/shell/present tools; protected artifact names fail closed inside and outside cases across all write tools and bash; mutating archive/patch commands and runtime-constructed shell/interpreter writes fail closed; read-only text commands and read-only `$(...)`/`bash -c`/`if...then` constructs stay allowed.
- 反例: Reverting any of the 6 hunks in `egress.ts`, `role-guard.ts`, or `shell.ts` causes its dedicated permanent regression (`pnpm backlog:prove-red BUG-796|797|800|801|807|808`) to fail red.

## What Changes

- Enforce `isHostViewSession` fail-closed on mutating tools, shell, `present`, and `ask_user_question` in `role-guard.ts`.
- Enforce protected artifact filename and `FINAL`/`VALIDATE`/`verdict` denial uniformly for targets resolving outside any case in `egress.ts` and `role-guard.ts`.
- Fail closed on mutating archive/patch/tree-sync commands targeting a case or its ancestors while preserving read-only inspection (`tar -t`, `unzip -l`, `git apply --check`, `patch --dry-run`) and safe `work/` archive creation.
- Add safe read-only text commands (`awk` without `-i`/redirection, `sort` without protected `-o`, `cut`, `uniq`, `comm`, `column`, `tac`, `nl`, `fold`, `tr`, `base64`, `which`, `type`, etc.) to `READ_ONLY_COMMANDS`.
- Parse shell substitutions (`$(...)`, backticks, `<(...)`, `>(...)`), `sh/bash -c`, and control keywords (`if`/`then`/`else`/`do`/`while`/`until`) recursively before evaluating outer statements.
- Fail closed on inline/heredoc interpreter mutations inside governed workspaces and unexpanded variable/glob write targets (including `sed -i`, `tee`, `mkfifo`/`mknod`) without a safe non-protected leaf directory.
- 明确不做：Does not modify `vendor/dsh` (R-001) or alter case-ledger/gate contracts.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/lib/shell.ts`
- Compatibility: Backwards-compatible compliance tightening; read-only workflows and safe `work/` outputs remain allowed.
- Acceptance: `tests/hitl/write-fence-matrix.spec.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/host/host-role-guards.spec.ts`, `tests/hitl/bash-differential.e2e.ts`

## Decomposition

- source_issue: `BUG-796-shell-archive-bypasses-hitl-fence`
- change_count: 1
- this_change: none
- carried_issues: `BUG-797-read-only-shell-commands-denied-as-writes`, `BUG-800-workspace-cwd-fence-gap`, `BUG-801-view-session-can-write`, `BUG-807-shell-substitution-false-deny`, `BUG-808-state-json-obfuscation-bypass`
- why_this_many: One contract family (`host-write-fence`): all six symptoms live in the single `ctx.tools.guard()` pre-execute enforcement pipeline (`role-guard.ts` -> `egress.ts` + `shell.ts`).
- not_split_because: Splitting into six changes would scatter one unified statement parser, path resolver, and guard entry across overlapping diffs.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/hitl/egress.ts`
- seam: gate
- bounded question: How does `ctx.tools.guard()` classify every tool and shell statement monotonically across read/write, view/active, inside/outside case, and literal/constructed targets?
- adjacent contracts: `run/protocol` (R-019/R-023/R-029)
- evidence seam: `tests/hitl/write-fence-matrix.spec.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/host/host-role-guards.spec.ts`
- not in scope: Case regular-file I/O readers (`BUG-809`), session ownership/binding (`BUG-793..804`)
- triggered policies: `openspec/rejected/platform.md`, `openspec/rejected/run.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/hitl/egress.ts`
- discovery entry: `openspec/specs/platform/host-boundary/spec.md`
- earliest capture layer: `tests/hitl/write-fence-matrix.spec.ts`

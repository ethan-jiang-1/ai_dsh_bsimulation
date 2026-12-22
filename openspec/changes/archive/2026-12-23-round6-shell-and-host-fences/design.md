# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-968` | decoy `validate.md` token or `cp`/`tee`/`sed -i` inside `for` loop | `runGate(runDir, 'pev')` returned `ok: true` | `tests/lib/gates/pev-contract.e2e.ts` :: `PEV detects VALIDATE.md loop tampering with decoys and non-redirect writers` |
| `BUG-981` | indirect `eval`, `sh -c`, `command eval`, `builtin eval` with dynamic `$` expansion | `answersWriteDecision` allowed command | `tests/hitl/egress-edge-paths.spec.ts` :: `indirect eval, sh -c, command eval, and builtin eval fail closed on dynamic targets` |
| `BUG-982` | bundled `bash -ce`, `env bash -ce`, `eval`, shell heredoc body | `evaluateHostToolGuard` allowed write to FINAL/verdict/VALIDATE | `tests/lib/host/host-role-guards.spec.ts` :: `Lead role-guard denies bundled bash -ce, eval, and bash heredoc writes to FINAL, verdicts, and VALIDATE` |
| `BUG-983` | `read` / `printf` array-subscript command substitution | `answersWriteDecision` allowed opaque execution | `tests/hitl/egress-edge-paths.spec.ts` :: `read array subscript command substitution fails closed` |
| `BUG-984` | repeated output flags (`-o`, `-t`, `sed w`) with protected earlier target | last-wins dropped earlier protected target | `tests/hitl/egress-edge-paths.spec.ts` :: `repeated output flags fail closed on every target instead of only the first` |
| `BUG-985` | `python3 -m <unknown-module>` against protected path | treated as read-only before checking allowlist | `tests/hitl/egress-edge-paths.spec.ts` :: `unwhitelisted python3 -m modules fail closed against protected writes` |
| `BUG-986` | attached `-e"..."`, `php -r`, `deno eval` | missed inline write primitive | `tests/hitl/egress-edge-paths.spec.ts` :: `attached -e flags, php -r, and deno eval fail closed in egress` |
| `BUG-987` | `grep`/`glob` on `candidates/cand-1/pev/<non-c>` | `VALIDATOR_ENCLOSING_DIRS_RE` hardcoded `pev/c` | `tests/lib/host/host-role-guards.spec.ts` :: `validator blind-read guard blocks grep and glob on non-c candidate pev lanes` |
| `BUG-988` | `(cd work && true)`, `pushd`/`popd`, `cd -` before write | cwd desync bypassed role-guard write fence | `tests/lib/host/host-role-guards.spec.ts` :: `Lead role-guard denies subshell cd, pushd/popd, and cd - cwd desync writes` |
| `BUG-989` | `xxd -r -p -- -fake human/ANSWERS.json` | `--` operand handling dropped protected output | `tests/hitl/egress-edge-paths.spec.ts` :: `xxd -- preserves leading-dash input operands before protected output` |
| `BUG-990` | `tar --checkpoint-action`, `GIT_EXTERNAL_DIFF`, `LESSOPEN`, `sort --compress-program`, `git --ext-diff` | exec flags/env hooks bypassed egress | `tests/hitl/egress-edge-paths.spec.ts` :: `tar checkpoint-action, GIT_EXTERNAL_DIFF, LESSOPEN, sort compress-program, and git --ext-diff fail closed` |
| `BUG-991` | `workingDirectory.set` throws during `enterSession` | reset mark stayed cleared | `tests/lib/host/host-workspace.spec.ts` :: `enterSession restores reset mark when workingDirectory.set throws` |
| `BUG-992` | two distinct `DSH_HOME` contexts share a session id | global fallback mark leaked across homes | `tests/lib/host/host-workspace.spec.ts` :: `view and reset fallback marks stay isolated across distinct DSH_HOME contexts` |
| `BUG-993` | panelist write fails with `isError: true` before creating file | `ownedVerdicts` stayed permanently poisoned | `tests/lib/host/host-role-guards.spec.ts` :: `failed or rejected panelist write does not permanently poison ownedVerdicts` |
| `BUG-994` | duplicate `append: true` entries targeting same canonical file in `writeTransaction` | second append overwrote first | `tests/lib/run/transaction-matrix.spec.ts` :: `writeTransaction preserves all bytes for duplicate append entries targeting one canonical file` |
| `BUG-995` | `readRetryBreakerSnapshot` called with symlinked `runDir` alias | non-canonical compare returned `null` | `tests/lib/host/retry-breaker-edge-paths.spec.ts` :: `readRetryBreakerSnapshot matches active trips across symlinked runDir aliases` |

## Context

- Plane: deterministic host/runtime guard plane (`packages/bizsim-pack/src/{hitl,host,lib}/`).
- Checked rejected: R-060, R-023, R-024 (bounded fail-closed static checks without growing an open-ended Bash emulator; read-only `vendor/dsh`).

## Goals / Non-Goals

- Goal: Close all 16 live Round 6 shell/host/guard/containment defects while preserving documented benign shell commands and `O_NOFOLLOW` leaf protection.
- Non-goal: No relaxation of `appendContained` symlink refusal (`BUG-996` closed `不修` due to `tests/lib/gates/artifact-gates.spec.ts:924`); no open-ended Bash interpreter.

## Decisions

1. **Multi-target helpers in `shell.ts` + `egress.ts`**: replaced single-target `sedWriteTarget`/`targetDirectoryOf`/`outputTargetOf` with `sedWriteTargets`/`targetDirectoriesOf`/`outputTargetsOf` and kept `copyWriteEntry` returning `null` when explicit `-t` directories are all safe (preserving `cp -t work human/ANSWERS.json`).
2. **Fail-closed dynamic/exec hooks**: rejected any `$` expansion inside dynamic `eval`/`sh -c` scripts, unwhitelisted `python3 -m` modules, attached inline interpreter flags (`php -r`, `deno eval`, `perl`/`ruby -e`), array-subscript command substitutions, and dangerous exec flags/env hooks (`tar --checkpoint-action`/`--use-compress-program`/`-I`, `sort --compress-program`, `git --ext-diff`, `GIT_EXTERNAL_DIFF`, `GIT_PAGER`, `PAGER`, `LESSOPEN`, `LESSCLOSE`, `EDITOR`, `VISUAL`) even when no protected path is named.
3. **Preserve parallel-call verdict invariant**: kept synchronous reservation inside `evaluateHostToolGuard` (`host-role-guards.spec.ts:458`) and added `releasePanelistVerdictOnFailure` wired to `ctx.on('tools/result', ...)` only when `result.isError === true` and the file does not exist on disk.
4. **Canonical keys & rollback**: keyed fallback view/reset sets by `${stateDir ?? '__no_home__'}\0${sessionId}`, restored `wasReset` on `workingDirectory.set` failure, tracked `pendingAppend` per canonical target in `writeTransaction`, and canonicalized `runDir` in `readRetryBreakerSnapshot`.
5. **`BUG-996` conflict resolution**: reverted the `write.ts` `openTarget` change and closed `BUG-996` as `不修` because `tests/lib/gates/artifact-gates.spec.ts:924` explicitly pins `O_NOFOLLOW` refusal even when `{ rejectSymlinks: false }`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `answersWriteDecision` / `shell.ts` | safe read-only allowed (`json.tool`, `http.server`, `cp -t work`) | opaque `$` / array-subscript / unknown `-m` / exec env hook fails closed | `eval "cat state.json"` stays allowed | `php -r`, `deno eval`, bundled `-ce`, `xxd --` covered | stateless per command | deterministic |
| `evaluateHostToolGuard` / `role-guard.ts` | non-matching paths delegate | unresolvable cwd (`subshell cd`) fails closed | `pev/c` still blocked | any `pev/[^/]+` lane blocked | `ownedVerdicts` keyed per session | `tools/result` `isError: true` releases uncommitted reservation |
| `runGate('pev')` | clean read-only passes | decoy `validate.md` + loop write verbs fail | single-target `>>?` still caught | multi-item loops & `cp`/`tee`/`sed -i` caught | checks full lead session | deterministic |
| `workspace.ts` / `retry-breaker.ts` / `write.ts` | absent home uses `__no_home__` key | throwing `workingDirectory.set` restores `wasReset` | direct path still matches | symlink alias canonicalized | isolated per `stateDir` | duplicate `append: true` preserves all bytes |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `retry-breaker.ts` / `write.ts` / `egress.ts` | `appendContained` retains `O_NOFOLLOW` (`BUG-996` `不修`); `readRetryBreakerSnapshot` canonicalizes aliases | unreadable/opaque script files fail closed in `scriptFilesTouched` |

## Alternatives

- Promote to openspec/rejected/: no (local bug fixes enforcing existing host/egress/PEV/state invariants; `R-060` already forbids growing an open-ended Bash emulator)

## Risks / Trade-offs

- Broadening `DANGEROUS_ENV_EXEC_RE` and `tar`/`sort`/`git` exec flags fails closed even without a protected path mention; verified all 188 tests across `egress.spec.ts`, `egress-edge-paths.spec.ts`, `write-fence-matrix.spec.ts`, and `bash-differential.e2e.ts` pass.

## Migration Plan

none

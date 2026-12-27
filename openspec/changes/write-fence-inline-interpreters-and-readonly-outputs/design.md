# Design

## Context

- Touched plane: deterministic software plane (with concise model-facing denial text).
- Checked rejected: `R-060` (do not extend an open-ended static Bash/script emulator — fail closed on arbitrary interpreter execution as a class); `R-023` (human-owned files remain fenced); `R-029` (restricted/research boundaries intact).
- Prior round: `BUG-1213` closed interpreter script files (`node work/x.js`, `python3 work/x.py`, etc.) as a class, leaving inline `-e`/`-c`, piped stdin into interpreters, `perl`/`ruby` under `editorVerdict`, and `base64`/`uniq`/`less`/`more` output targets open.

## Goals / Non-Goals

- Goals:
  - Delete `SCRIPT_WRITE_PRIMITIVE` from `egress.ts` so inline interpreter safety no longer depends on keyword regex matching.
  - Route `perl` and `ruby` exclusively through `INTERPRETER_HEADS` (removing duplicate `editorVerdict` branches).
  - Share `base64OutputTargets`, `uniqOutputTargets`, and `lessOutputTargets` from `shell.ts` across `appendStatementTargets` and `egress.ts#outputTargetsOf`.
  - Hoist `outputTargetsOf(view)` in `resolvedStatementMatch()` to cover all heads (closing both `PROTECTED_WRITE_FILES` and `role-guard.ts` role-owned targets).
  - Refuse piped stdin into `INTERPRETER_HEADS` except `python`/`python3 -m json.tool` without explicit write flags.
- Non-Goals:
  - Emulating arbitrary JS/Python/Perl/Ruby/PHP/Deno ASTs (`R-060`).
  - Changing `READ_ONLY_PYTHON_MODULES` membership or blocking bare `node` / `--version` checks.

## Decisions

1. **Class refusal for inline/stdin/heredoc/pipe/preload/discovery interpreters (`egress.ts`, `shell.ts`)**:
   - Check disallowed interpreter flags (`-e`/`-p`/`-r`/`--eval`/`--print`/`--require`/`--loader`/`--experimental-loader`/`--import`/`--input-type`/`--test`/`--run` on `node`/`nodejs`; `-c`/`--eval` on `python`/`python3`; `-e`/`-E`/`-p`/`-n`/`-i`/`-M` on `perl`; `-e`/`-r`/`-n`/`-p`/`-i` on `ruby`; `-r`/`-R`/`-B`/`-E`/`-F`/`-a` on `php`; `eval`/`run`/`test`/`repl` on `deno`) BEFORE the `CASE_CLI_BASENAMES` check so `node --require evil.js bin/bsim.mjs` cannot bypass.
   - Check `pythonModuleWriteInfo` before the stdin `-` check so `python3 -m json.tool - work/out.json < state.json` stays allowed while `python3 -m json.tool - state.json < work/forged.json` (protected target) and `python3 - < work/x.py` (no read-only module) are denied.
   - Resolve `operands` against `resolvedProtectedEntry` before returning generic `'write'` on inline flags so `perl -e 'print 1' human/ANSWERS.json` keeps reporting the exact `human-owned` policy denial.
   - Update `pythonModuleWriteInfo` in `shell.ts` to treat bundled `-c` flags (e.g. `-uc`, `-Bc`) and `--eval=` as inline scripts returning `null`.
   - In `shell.ts#pipelinesTouchPath`, refuse stages `index >= 1` whose head is in `INTERPRETER_HEADS`, except `python`/`python3 -m json.tool` without explicit write flags or governed `bsim` CLI invocations.
2. **Single-owner output target extractors (`shell.ts` -> `egress.ts`)**:
   - Export `base64OutputTargets` (`-o`, `--output`), `uniqOutputTargets` (2nd positional operand skipping `-f`/`-s`/`-w`/`--skip-fields`/`--skip-chars`/`--check-chars` value flags and `-`), and `lessOutputTargets` (`-o`, `-O`, `--log-file`, `--LOG-FILE`) from `shell.ts`.
   - Wire all three into `shell.ts#appendStatementTargets` (for `base64`, `uniq`, `less`, `more`) and `egress.ts#outputTargetsOf`.
   - Hoist `for (const out of outputTargetsOf(view))` immediately after `view.redirectTargets` in `egress.ts#resolvedStatementMatch`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `answersWriteDecision` (shell interpreter & readonly output flags) | Unbound workspace with `cases: []` returns `null` | Unquoted heredoc / opaque metasyntax / bundled `-c`/`-e` / dynamic string concat fails closed (`deny`) | Unchanged: sibling case protected files remain fenced regardless of bound case | Bound case refuses inline/stdin/heredoc/pipe/preload interpreters and `base64`/`uniq`/`less` writes to protected targets | Same-session and unbound-session in a workspace with cases both enforce identical deny rules | Denial leaves no state mutation; subsequent benign `python3 -m json.tool`, `uniq <file>`, or `node bin/bsim.mjs` passes (`null`) |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `answersWriteDecision` / `evaluateHostToolGuard` | `resolvedProtectedEntry` resolves via `canonicalPath`, denying symlinked output targets like `base64 -o link-to-state` | `unreadable: true` fails closed with `BIZSIM_WORKSPACE_UNREADABLE` on opaque syntax and targets under `runs/` |

## Alternatives

- Extending `SCRIPT_WRITE_PRIMITIVE` with more method-name / concat regexes — rejected under `R-060` (undecidable against Turing-complete inline code).
- Removing `base64`, `uniq`, `less`, `more` from `READ_ONLY_COMMANDS` — rejected because `egress.spec.ts` explicitly expects `uniq decisions/DECISIONS.md` and `base64 decisions/DECISIONS.md` to stay allowed for inspection.
- Promote to openspec/rejected/: no (already covered by R-060)

## Risks / Trade-offs

- Any agent previously running ad-hoc `python3 -c "print(...)"` or `node -e "console.log(...)"` inside a bound case will be refused and must use `bsim`, `python3 -m json.tool`, `jq`, or direct file tools. Verified zero uses exist in `presets/`, `scaffold/`, or `probes/eval/cases*`.
- BSD `base64 -D -o` is macOS-specific; the real `/bin/bash` oracle gates those two samples on `process.platform === 'darwin'`, while the policy-level assertion runs on all platforms.

## Migration Plan

none

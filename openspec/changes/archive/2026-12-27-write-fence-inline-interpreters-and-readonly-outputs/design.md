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

1. **Default-deny allowlist for interpreters inside a bound case (`egress.ts`, `shell.ts`)**:
   - Replace fragile flag regexes with a default-deny allowlist inside `INTERPRETER_HEADS`: allow only bare REPL (`args.length === 0`), single version/help queries (`-v`, `-V`, `--version`, `-h`, `--help`), governed `bsim` CLI invocations (`node`/`nodejs` with zero leading flags before `bin/bsim*` and no stdin/heredoc), and read-only Python `-m` modules started directly (`args[0]` is `-m`/`--module`/`-m<mod>`) without heredoc, write flags, or protected/unresolvable targets. Every other `node`/`nodejs`/`python`/`python3`/`perl`/`ruby`/`php`/`deno` invocation fails closed (closing `ruby -0777e`, `perl -0e`, `perl -00mEvil`, `deno task`/`bench`/`serve`, `php -d`, `node 0<`).
   - Resolve `operands` against `resolvedProtectedEntry` before returning generic `'write'` so `perl -e 'print 1' human/ANSWERS.json` keeps reporting the exact `human-owned` policy denial.
   - Update `pythonModuleWriteInfo` in `shell.ts` to treat bundled `-c` flags and `--eval=` as inline scripts returning `null`, and add `-m` to `INTERPRETER_PRELOAD_FLAGS.perl`.
   - In `shell.ts#pipelinesTouchPath`, walk every statement recursively (including `wrappedShellScript` such as `bash -c 'node'` and compound `{ true; node; }`) on downstream pipe stages, failing closed on any `INTERPRETER_HEADS` call except read-only `python`/`python3 -m json.tool` without explicit write flags.
2. **Single-owner output target extractors (`shell.ts` -> `egress.ts`)**:
   - Export `dashOOutputTargets` (`-o`/`--output` and unambiguous `--o*` `getopt_long` prefixes; shared by `sort` and `base64`), `uniqOutputTargets` (2nd positional operand skipping all `--*` flags, consuming the next arg on unambiguous `--skip-f*`/`--skip-c*`/`--check-c*` value prefixes, and skipping `-`), and `lessOutputTargets` (`-o`, `-O`, non-alpha short bundles like `-~o`, and `--log-f*`/`--LOG-F*` prefixes) from `shell.ts`.
   - Wire all three into `shell.ts#appendReadonlyOutputTargets` (for `sort`, `base64`, `uniq`, `less`, `more`, `xxd`) and `egress.ts#outputTargetsOf`.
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

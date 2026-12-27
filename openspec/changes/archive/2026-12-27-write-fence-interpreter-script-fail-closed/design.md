# Design

## Context

- Touched plane: deterministic software plane, host tool-guard boundary in `packages/bizsim-pack/src/hitl/egress.ts`.
- Checked rejected: `R-060` (opaque dynamic shell syntax fails closed) — this change applies the same fail-closed rule to interpreter script files; no rejected route is reopened.

## Goals / Non-Goals

- Goals:
  - Fail closed on every Node/Python/Perl/Ruby/PHP script file executed by a bound case, including read-only, stdin, and preload code.
  - Keep the existing governed `bin/bsim` CLI path and shell-script parser usable.
  - Prove the bypass and the fix against real `/bin/bash` writes.
- Non-Goals:
  - Redesign the shell-script parser or add a new sandbox.
  - Weaken or broaden the protected-file list.
  - Change direct write/edit or `bsim` governed writes.

## Decisions

1. **Remove the interpreter-script path:** Any Node/Python/Perl/Ruby/PHP script file is arbitrary code and cannot be proven safe by static write-primitive enumeration (Perl/Ruby paren-less `system`, backticks, Python dynamic imports, etc.). `scriptFilesTouched` refuses every such script file; the existing `bin/bsim` interpreter skip remains the governed exception. Awk script files keep their read-only-aware write predicate because the existing read-only awk contract is tested.
2. **Collect all executed script inputs:** `shellScriptPathsOf` collects interpreter stdin redirects and preload flags (`-r`/`--require`/`--loader`/`--import`, Ruby `-r`, Perl `-M`) as script files. Node `--test` and non-read-only Python `-m` modules are refused at the statement boundary; the awk `-f` branch uses `awkScriptWrites`, which strips strings and balanced parentheses before looking for redirection.
3. **Policy boundary:** Read-only Node/Python/Perl/Ruby/PHP scripts are denied by this class-level contract; shell scripts keep the existing parser, read-only awk comparisons remain allowed, and the governed `bsim` CLI is exempted by its exact path. This removes the unbounded static-analysis surface instead of adding more language primitives.
4. **Differential oracle:** Add A28–A39 (Node/Python direct, stdin, Node preload, awk, Perl/Ruby/Python shell execution, Node `-` stdin, `node --test`, and `python3 -m unittest discover`) and `journal.md` in `PROTECTED_TARGETS`; a separate policy test locks refusal of read-only Node scripts, while the existing read-only awk test stays green. The real `/bin/bash` oracle proves the attack writes before the guard assertion checks denial.
3. **Spec and docs:** Extend `platform/host-runtime` with the interpreter-script fail-closed scenario and add one README note. Shell-script parsing and the direct tools remain unchanged.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `scriptFilesTouched` class refusal | read-only awk and `bin/bsim` pass | Node/Python/Perl/Ruby/PHP script file (read-only or not) is denied | no stored state; legacy shell-script behavior unchanged | computed path (`"jour"+"nal.md"`) denied before execution | same predicate for every bound-case Lead/worker invocation | no retry; deterministic denial |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| interpreter script file read | `caseFiles` containment/read path applies; unreadable non-missing file is already fail-closed | unreadable existing script returns `content: null` and denies |

## Alternatives

- Keep literal scanning and add more filename variants: rejected — concatenation, variables, and arbitrary interpreter code reopen the class.
- Deny all shell scripts: rejected — shell scripts have a maintained parser and existing positive/negative coverage; the defect is specifically the opaque interpreter script write path.
- Add a new OS sandbox: rejected for this change — a larger product change outside the audit fix; fail-closed is the narrow structural fix.
- Promote to openspec/rejected/: no (applies the existing R-060 fail-closed stance; no new route)

## Risks / Trade-offs

- Some legitimate Node/Python/Perl/Ruby/PHP scripts under `work/` will now be denied, including read-only ones. This is intentional fail-closed behavior; shell scripts, read-only awk scripts, the governed `bsim` writer, and direct file tools remain available.
- The guard's protected-target snapshot now includes `journal.md`; existing commands that read it remain allowed and only mutating forms are denied.

## Migration Plan

none

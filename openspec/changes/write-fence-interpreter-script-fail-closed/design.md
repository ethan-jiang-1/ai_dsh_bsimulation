# Design

## Context

- Touched plane: deterministic software plane, host tool-guard boundary in `packages/bizsim-pack/src/hitl/egress.ts`.
- Checked rejected: `R-060` (opaque dynamic shell syntax fails closed) — this change applies the same fail-closed rule to interpreter script files; no rejected route is reopened.

## Goals / Non-Goals

- Goals:
  - Fail closed when an interpreter script file executed by a bound case contains a write primitive.
  - Keep the existing governed `bin/bsim` CLI path and read-only interpreter scripts usable.
  - Prove the bypass and the fix against real `/bin/bash` writes.
- Non-Goals:
  - Redesign the shell-script parser or add a new sandbox.
  - Weaken or broaden the protected-file list.
  - Change direct write/edit or `bsim` governed writes.

## Decisions

1. **Fail closed at `scriptFilesTouched`:** The guard no longer treats the absence of a protected literal in an interpreter script as proof of safety. If an executed interpreter script file contains any interpreter write primitive, deny it. The predicate excludes the shell-only redirect arm, so JS/Python `>` comparisons and `=>` arrows in read-only scripts stay allowed. The existing `bin/bsim` interpreter skip remains the governed exception.
2. **Collect all executed script inputs:** `shellScriptPathsOf` collects interpreter stdin redirects and preload flags (`-r`/`--require`/`--loader`/`--import`, Ruby `-r`, Perl `-M`) as script files. The awk `-f` branch fails closed whenever `awkScriptWrites` is true.
3. **Language-appropriate shell execution:** `interpreterShellExecWrites` catches Perl/Ruby/PHP `system`/`exec`/backticks/`%x`/`qx`, and Python `__import__("os").system`/`os.exec*`, without treating every JS template literal as code. `awkScriptWrites` strips quoted strings and balanced parentheses before looking for print redirection, so `print (2 > 1)` stays read-only.
4. **Differential oracle:** Add A28–A37 (Node/Python direct, stdin, Node preload, awk, Perl/Ruby/Python shell execution, and Node `-` stdin) and `journal.md` in `PROTECTED_TARGETS`; strengthen B14 to a read-only Node script containing `>` and `=>`, and B15 to a read-only awk comparison. The real `/bin/bash` oracle proves the attack writes before the guard assertion checks denial.
3. **Spec and docs:** Extend `platform/host-runtime` with the interpreter-script fail-closed scenario and add one README note. Shell-script parsing and the direct tools remain unchanged.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `scriptFilesTouched` interpreter-script write predicate | read-only interpreter script and `bin/bsim` pass | script file containing a write primitive is denied | no stored state; legacy shell-script behavior unchanged | computed path (`"jour"+"nal.md"`) denied before execution | same predicate for every bound-case Lead/worker invocation | no retry; deterministic denial |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| interpreter script file read | `caseFiles` containment/read path applies; unreadable non-missing file is already fail-closed | unreadable existing script returns `content: null` and denies |

## Alternatives

- Keep literal scanning and add more filename variants: rejected — concatenation, variables, and arbitrary interpreter code reopen the class.
- Deny all shell scripts: rejected — shell scripts have a maintained parser and existing positive/negative coverage; the defect is specifically the opaque interpreter script write path.
- Add a new OS sandbox: rejected for this change — a larger product change outside the audit fix; fail-closed is the narrow structural fix.
- Promote to openspec/rejected/: no (applies the existing R-060 fail-closed stance; no new route)

## Risks / Trade-offs

- Some legitimate interpreter scripts that write under `work/` will now be denied. This is intentional fail-closed behavior; the governed `bsim` writer and direct file tools remain available. Read-only interpreter scripts stay allowed.
- The guard's protected-target snapshot now includes `journal.md`; existing commands that read it remain allowed and only mutating forms are denied.

## Migration Plan

none

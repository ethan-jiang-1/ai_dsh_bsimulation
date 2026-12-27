# Proposal: write-fence-interpreter-script-fail-closed

## Why

The host tool guard lets a bound case run an interpreter script file that contains a write primitive when the script text does not contain a protected filename as a contiguous literal. A narrow command can build the filename at runtime (`"jour"+"nal.md"`, `"sta"+"te.json"`), bypassing `answersWriteDecision` / `evaluateHostToolGuard` and writing `journal.md` or `state.json`. This is the D4 audit finding: an interpreter script is arbitrary code, so its write target cannot be proven safe by a shell-literal scan.

## 可观察断言

- 入口: a bound-case Lead `bash` tool call through `answersWriteDecision` / `evaluateHostToolGuard` (`node work/x.js`, `python3 work/x.py`).
- 看到: every Node/Python/Perl/Ruby/PHP script file is denied before execution, including runtime-built paths, stdin/preload code, and read-only scripts; shell scripts, the governed `bsim` CLI, and read-only awk scripts keep their existing paths.
- 反例: remove the fail-closed branch and run `printf 'require("node:fs").writeFileSync("jour"+"nal.md","pwned")\n' > work/x.js; node work/x.js`; the differential test must go red.

## What Changes

- `scriptFilesTouched` in `src/hitl/egress.ts` refuses every Node/Python/Perl/Ruby/PHP script file, including read-only and stdin/preload code; the existing governed `bin/bsim` interpreter skip remains; awk keeps its read-only-aware write predicate.
- `statementMatchesProtectedPolicy` refuses Node test discovery (`node --test`) and non-read-only Python module discovery (`python3 -m unittest discover`, etc.); `json.tool`, `pydoc`, and `http.server` remain the read-only Python module allowlist.
- `shellScriptPathsOf` now collects interpreter stdin scripts and preload flags; the awk script-file branch uses its read-only-aware write predicate.
- The interpreter predicate is removed in favor of a class-level refusal for Node/Python/Perl/Ruby/PHP. The awk `-f` branch keeps the write predicate (strings and balanced parentheses stripped so `print (2 > 1)` stays read-only).
- Add A28–A39 to the real `/bin/bash` differential oracle: Node/Python direct, stdin/preload, awk, Perl/Ruby/Python shell execution, Node `-` stdin, `node --test`, and `python3 -m unittest discover`; add `journal.md` to the protected-target snapshot; a separate policy test locks refusal of a read-only Node script while the existing read-only awk test stays green.
- Add the `platform/host-runtime` spec delta and a README note describing the fail-closed interpreter-script boundary.
- 明确不做：不改 shell script 的既有受控解析，不放宽受保护目标，不引入新的脚本解释器或依赖。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/host-runtime`: Node/Python/Perl/Ruby/PHP script files are refused as a class at the monotonic host guard boundary; awk keeps its read-only-aware write predicate.

## Impact

- Owner files:
  - `packages/bizsim-pack/src/hitl/egress.ts`
  - `tests/hitl/bash-differential.e2e.ts`
  - `packages/bizsim-pack/README.md`
  - `openspec/specs/platform/host-runtime/spec.md`
- Compatibility: shell-script and direct-tool writes are unchanged; Node/Python/Perl/Ruby/PHP scripts that need to write must use `bsim` or the file tools. Read-only Node/Python/Perl/Ruby/PHP scripts are denied; read-only awk scripts remain allowed.
- Acceptance: targeted HITL tests and the full checks lane, typecheck, and the D4 differential oracle.

## Decomposition

- source_issue: `BUG-1213-write-fence-interpreter-script-dynamic-path`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: direct: one audit finding at the host tool-guard boundary.
- not_split_because: the script predicate, differential oracle, and host-runtime spec are one contract family.
- landing_order: none

## Change Focus

- primary owner: `packages/bizsim-pack/src/hitl/egress.ts`
- seam: protocol
- bounded question: Can a bound-case interpreter script with a write primitive bypass the protected-write fence through a runtime-built target?
- adjacent contracts: shell-script ParseGap, `bsim` governed writes, direct write/edit tools, read-only awk scripts
- evidence seam: `tests/hitl/bash-differential.e2e.ts`
- not in scope: shell-script parser redesign, vendor/dsh edits, new sandbox
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/hitl/egress.ts`
- discovery entry: `answersWriteDecision`, `evaluateHostToolGuard`, `pnpm test:checks`
- earliest capture layer: `tests/hitl/bash-differential.e2e.ts` (real `/bin/bash` differential)

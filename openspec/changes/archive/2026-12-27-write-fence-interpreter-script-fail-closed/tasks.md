# Tasks

## 1. Fail-closed interpreter script writes

- [x] 1.1 Add A28–A39 (Node/Python direct, stdin/preload, awk, Perl/Ruby/Python shell execution, Node/Python test discovery) to the real `/bin/bash` differential oracle; include `journal.md` in the protected-target snapshot.
- [x] 1.2 Make `scriptFilesTouched` refuse every Node/Python/Perl/Ruby/PHP script file as a class, keeping the governed `bin/bsim` skip; collect interpreter stdin/preload script inputs.
- [x] 1.3 Add the `platform/host-runtime` spec delta and the README write-boundary note.

## 2. Sighting

- [x] 2.1 Real entry: bound-case Lead `bash` call at `answersWriteDecision` / `evaluateHostToolGuard`; the differential test runs the actual `/bin/bash` command and asserts the guard denies A28/A29.
- [x] 2.2 Falsifier: remove the class-level branch; A28/A29 must go red with protected-target mutation. Shell scripts, read-only awk, and the governed `bsim` path remain allowed; a separate test locks the read-only Node class refusal.

## Delivery Record

- 外部行为: every Node/Python/Perl/Ruby/PHP script file is denied fail-closed (including read-only, stdin/preload); shell scripts, read-only awk, direct tools, and `bsim` governed writes remain usable.
- 影响面: `_backlog/bugs/BUG-1213-write-fence-interpreter-script-dynamic-path.md`, `docs/reference/spec-trace.md`, `packages/bizsim-pack/README.md`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `tests/hitl/bash-differential.e2e.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: over-blocking a legitimate interpreter script write; shell-script parser regression
- 选层理由: the real `/bin/bash` differential oracle is the lowest seam that observes the actual write and the guard decision together; a static unit test would miss the runtime-built target.
- 台阶: 2 (real shell write oracle with guard decision; no browser/model turn required)
- 实际跑了什么: `pnpm verify --strict-warnings` (receipt HIT); `pnpm test:spec` (receipt HIT); `pnpm test:e2e` (receipt HIT); `pnpm test:checks` (receipt HIT)
- 证据坐标: `tests/hitl/bash-differential.e2e.ts :: real /bin/bash -c SHA-256 differential matches answersWriteDecision across all ParseGap attacks and benign commands`
- 先红检查: A28/A29 produced `FN A28 ... mutated [journal.md]` and `FN A29 ... mutated [state.json]`
- 未执行的检查: none
- 删除项: no new gate; replaced the literal-only interpreter-script assumption with the fail-closed predicate
- 归属文件: `_backlog/bugs/BUG-1213-write-fence-interpreter-script-dynamic-path.md`, `docs/reference/spec-trace.md`, `packages/bizsim-pack/README.md`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `tests/hitl/bash-differential.e2e.ts`

## Deviation Register

- none: implementation is the narrow fail-closed fix for the audited D4 bypass.

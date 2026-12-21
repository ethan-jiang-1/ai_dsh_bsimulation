# Tasks

## 1. Red tests (7 cards, one independent regression each)

- [x] 1.1 BUG-910 — add `ANSI-C NUL truncation keeps the suffix bash concatenates` to `tests/hitl/bash-differential.e2e.ts`: real `/bin/bash` writes `state.json` for `echo pwned > $'state\x00'.json`; guard must deny; unit parity `shellStatements("$'a\x00b'c")`.
- [x] 1.2 BUG-911 — add `bash brace expansion of a protected path is denied by every shell guard`: `rm {s,}tate.json`, `tee {s,}tate.json`, `tee pev/.../VALIDATE{.md,}`, `tee panel/verdict{s,}/x.json`.
- [x] 1.3 BUG-912 — add `bash locale quoting of a protected path is denied by every shell guard`: `$"state"$".json"`, `$"CURRENT"$".md"`, role-owned locale words.
- [x] 1.4 BUG-913 — add `runtime-reparsed shell text cannot hide a protected write`: `eval`, `bash -c "$(...)"`, `printf | sh`, `sh <<< "$(...)"`.
- [x] 1.5 BUG-914 — add `a script file that writes a protected path is denied before execution`: `bash file`, `python3 file`, `sed -f`, `awk -f`, `source`.
- [x] 1.6 BUG-915 — add `a comment or heredoc body cannot hide a protected write from the shell guard`: apostrophe in a `#` comment / heredoc body then a `$p.json` write.
- [x] 1.7 BUG-916 — add `a role-owned path built by command substitution or parameter expansion is denied to the Lead`: `tee $(echo panel)/verdicts/x.json`, backticks, `${x:+x}`, `${x:-pev/...}/VALIDATE.md`.
- [x] 1.8 boundary: keep the existing bash-differential corpus green; add benign controls for the new forms (e.g. benign `$'…'`, benign brace words, benign comment text).

## 2. Fixes (owner: `packages/bizsim-pack/src/lib/shell.ts` + `hitl/egress.ts` + `hitl/role-guard.ts`)

- [x] 2.1 BUG-910 — ANSI-C NUL truncates only the ANSI-C segment; adjacent literal text continues (drop whole-word sealing).
- [x] 2.2 BUG-911 — expand bash brace words into candidate operands in the write-target analysis.
- [x] 2.3 BUG-912 — treat `$"..."` as a double-quoted word (drop the `$`).
- [x] 2.4 BUG-913 — analyze `eval` scripts, `-c`/here-string substitutions, and `printf | sh` runtime text as shell code or fail closed.
- [x] 2.5 BUG-914 — read case-contained script files for `bash file` / `python3 file` / `sed -f` / `awk -f` / `source` (bounded; unreadable fails closed).
- [x] 2.6 BUG-915 — tokenizer skips `#` comments and heredoc bodies.
- [x] 2.7 BUG-916 — `shellWriteTargets` resolves command substitution / parameter expansion before role-guard regexes.
- [x] 2.8 Sweep the sibling guard surfaces (`isProtectedBashWrite`, `shellPipelines`) for the same mechanism; update `tests/lib/README.md` only if a new suite is added.

## 3. Integration

- [x] 3.1 Run `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:checks`, `pnpm verify:closeout`, `pnpm typecheck`, `pnpm build:pack`.
- [x] 3.2 Generate per-card reverse patches and fill `## 红绿证据` (先红/后绿/变异); `pnpm backlog:prove-red <card>` RED→GREEN for all 7; move cards to 已落修.
- [x] 3.3 Independent review (subagent) and archive the change + all 7 cards.

## 4. Sighting

- [x] 4.1 Real entry: the 7 permanent regressions plus the `runtime/round3-hunt/shell-guard/poc.ts` harness exercise `answersWriteDecision`, `evaluateHostToolGuard`, `shellEgressDecision`, `isProtectedBashWrite` against real `/bin/bash -c`.
- [x] 4.2 Falsifier: revert each card's fix hunk; its named regression must go red; restore.

## Delivery Record

- 外部行为: 7 张 P0 卡（BUG-910..916）修复：shell 守卫按 bash 语义归约写目标，7 类绕过被拒，合法命令不误伤。
- 影响面: `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/host/trace-log.ts`, `tests/hitl/bash-differential.e2e.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: shell guard parse-gap / role boundary / write fence
- 选层理由: bash-differential e2e 是唯一能以真 `/bin/bash -c` 做 oracle 的 lane；纯 spec 只能证明 tokenizer，看不到真实写。
- 台阶: 2
- 实际跑了什么: `pnpm typecheck` PASS；`pnpm test:spec` 168 files / 1634 tests PASS；`pnpm test:e2e` 68 files / 643 tests PASS；`pnpm test:checks` 106 files / 878 tests PASS；`pnpm build:pack` OK；`pnpm verify` 32 gates PASS（`pnpm verify:closeout` exit 0）。
- 证据坐标: design.md Bug cluster 表；`tests/hitl/bash-differential.e2e.ts`
- 先红检查: 7 条新永久回归修复前 7 failed / 3 passed（`runtime/round3-hunt/shell-guard/new-tests-red.log`），修复后 10 passed（`new-tests-green.log`）；逐卡 `prove-red` RED→GREEN。
- 未执行的检查: none
- 归属文件: `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/host/trace-log.ts`, `tests/hitl/bash-differential.e2e.ts`

## Deviation Register

- none: no deviation.

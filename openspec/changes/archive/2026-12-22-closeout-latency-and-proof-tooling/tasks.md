# Tasks

## 1. Reader and title argv (two proof-tool defects)

- [x] 1.1 Add the blank-context-line regression to `tests/checks/backlog/prove-red.test.ts`: a fenced diff whose last hunk line is a single-space context line must be kept whole and pass `git apply`.
- [x] 1.2 `redGreenEvidence` (`tools/backlog/card.ts`): replace the whole-patch `.trim()` with newline-only edge stripping.
- [x] 1.3 `selectRunner` (`tools/backlog/prove-red.ts`): pass the Vitest title pattern as one `--testNamePattern=<pattern>` argv token; cover a `--`-prefixed permanent regression title end-to-end.
- [x] 1.4 Update the `selectRunner` argument assertions for the new token and the `--` title.

## 2. Batch prove-red

- [x] 2.1 Extract `proofTarget` validation; create ONE shared worktree and start ONE watch-mode Vitest instance (`startVitest` root=worktree, watcher unregistered, `invalidateFile`, `setGlobalTestNamePattern`, `runTestFiles`; read `state.getFiles()` pass/fail).
- [x] 2.2 Per card: apply its own reverse patch → RED → `git checkout --` reset → final union-pattern clean-state GREEN; collect every failure with its card id and continue.
- [x] 2.3 CLI `--batch <card>...` and `--cards-from <file>`; single-card path and output unchanged; export `proveRedBatch` and `parseProveRedArgs`.
- [x] 2.4 Batch tests: one shared worktree with `--keep`, reset/cleanup, per-card RED→GREEN, non-biting card error, `--cards-from` parsing.

## 3. Closeout contract and verification

- [x] 3.1 Write the round defaults into `openspec/methods/bug-fix.md`: file-level reverse patch precedent, reviewer timebox/blocker-only/3–5 sample/no full rerun, targeted then one `verify:closeout`, batch entry.
- [x] 3.2 Note the batch entry in `docs/engineering/testing.md`.
- [x] 3.3 Run the affected tests and `pnpm verify:closeout`.
- [x] 3.4 Independent reviewer re-check.

## 4. Sighting

- [x] 4.1 Real entry: `pnpm backlog:prove-red --batch` on six archived Round 3 cards printed per-card RED→GREEN and exited 0.
- [x] 4.2 Falsifier: `-t` argv → the `--`-title test fails; `.trim()` → context-line test fails; a non-biting reverse patch → the batch names the card.

## Delivery Record

- 外部行为: `pnpm backlog:prove-red --batch <card>...` / `--cards-from <file>` proves a card set with one shared worktree and one watch-mode Vitest instance while printing the same per-card RED→GREEN lines; the single-card path is unchanged; `--`-prefixed permanent regression titles and reverse patches ending in a blank context line now work; `openspec/methods/bug-fix.md` carries the closeout defaults.
- 影响面: `tools/backlog/prove-red.ts`, `tools/backlog/card.ts`, `tests/checks/backlog/prove-red.test.ts`, `openspec/methods/bug-fix.md`, `docs/engineering/testing.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: proof-tool regression (batch state/caching, argv parsing, patch reading) and rule drift in the closeout contract doc
- 选层理由: tooling-only; temporary git repos driven by the real Vitest instance in `tests/checks` exercise the argument path, the patch reader and the batch state machine at the cheapest real seam. There is no product path or browser to aim at (`台阶: n/a`); a lower static check is blind to the argv/patch runtime behavior.
- 台阶: n/a
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/checks/backlog/prove-red.test.ts` = 13 passed; `pnpm exec vitest run --config vitest.config.ts tests/checks/backlog/` = 6 files / 53 tests; `pnpm verify:closeout` = verify 32 gates PASS; test:spec 170 files / 1655 tests; test:e2e 68 files / 644 tests; test:checks 106 files / 884 tests (exit 0), re-run after the reviewer's blocker fixes in a clean worktree holding only this change (same counts, exit 0); `pnpm backlog:prove-red --batch` on six archived Round 3 cards = 6/6 RED→GREEN in 23.4s; single-card `pnpm backlog:prove-red BUG-937-...` = RED→GREEN; independent reviewer `subagent:closeout-proof-reviewer` = REVIEW: PASS after two blocker fixes (bug-fix.md anti-pattern contradiction; batch cwd).
- 证据坐标: `tools/backlog/prove-red.ts`, `tools/backlog/card.ts`, `tests/checks/backlog/prove-red.test.ts`
- 先红检查: restoring `-t <pattern>` as two argv tokens turned the `--`-prefixed-title test red (`the failure does not name the permanent regression`); restoring `.trim()` turned the blank-context-line test red (`evidence.patch` lost the trailing space); removing the batch `process.chdir(worktree)` turned the cwd-reading `a guard bites` batch test red; the non-biting batch card is named by `the named test passed with the reverse patch applied; it does not bite`.
- 未执行的检查: `pnpm test:mutants`, `pnpm test:coverage`, `pnpm test:client:whole`, `pnpm verify:ci` — not required for this tools/docs-only change (no product code, no shipped pack surface).
- 归属文件: `tools/backlog/prove-red.ts`, `tools/backlog/card.ts`, `tests/checks/backlog/prove-red.test.ts`, `openspec/methods/bug-fix.md`, `docs/engineering/testing.md`

## Deviation Register

- none: all acceptance criteria landed as scoped; no deviation from the issue's change map.

# Tasks

## 1. Pre-write validation

- [x] 1.1 Red test first: a fresh workspace with empty / newline `--question`
      exits non-zero and leaves no `runs/`; an existing run set keeps its marker
      and `.gitignore` bytes.
- [x] 1.2 Validate the question in `init` before `ensureRunsDir` /
      `writeRunSetMarker`.
- [x] 1.3 Keep `initRun`'s direct validation and add the question to the
      rejected-input matrix.

## 2. Verification

- [x] 2.1 `node --test tests/cli/case-creation.test.mjs` (7 pass)
- [x] 2.2 `pnpm test` (1081 pass, 0 fail)
- [x] 2.3 `pnpm verify:fast` (15 gates PASS)
- [x] 2.4 `pnpm openspec:check` (PASS)

## Delivery Record

- 外部行为: an empty or multi-line `--question` is refused before the first
  run-set write; a fresh workspace keeps no `runs/`, `.gitignore`, or marker.
- 影响面: `scripts/bsim/commands/lifecycle.mjs`,
  `tests/cli/case-creation.test.mjs`.
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/cli/case-creation.test.mjs` (7 pass);
  `pnpm test` (1081 pass, 0 fail); `pnpm verify:fast` (15 gates PASS);
  `pnpm openspec:check` PASS. The fresh-workspace test reproduces the old
  residue and now passes.
- 未执行的检查: full `pnpm test` rerun; `pnpm verify:fast`.

## Deviation Register

- none: question validation is duplicated at the command and `initRun` boundary;
  both rules are identical and the command owns the run-set write.

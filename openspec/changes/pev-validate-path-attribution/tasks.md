# Tasks

## 1. Red test and shared-reader implementation

- [x] 1.1 Add the failing regression in `tests/lib/gates/gates.spec.ts` (workdir, `cd`, direct control, and two read-only boundaries), reusing the v4 session-log fixture.
- [x] 1.2 Add `src/lib/shell.ts` (statements, operands, write targets with `workdir`/`cd`), switch `src/hitl/egress.ts` to it, and resolve the PEV attribution through it.
- [x] 1.3 Record the decisions and non-goals in `design.md`; no spec delta (`x-conforms-to` covers the PEV anti-tamper requirement).

## 2. Sighting

- [x] 2.1 Real entry: `bsim check --gate pev` over a real Lead session log; the three write shapes fail naming the mutation and the two read shapes stay green.
- [x] 2.2 Falsifier: the reverse patch restores the substring-only attribution; the named regression must go red on the `workdir` case.

## Delivery Record

- 外部行为: a Lead's `VALIDATE.md` mutation is attributed by the path the shell actually writes, including `workdir` and `cd` forms; read-only commands that mention the file keep passing.
- 影响面: `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `tests/lib/gates/gates.spec.ts`; window also names the neighbouring changes' files: `docs/reference/spec-trace.md`, `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/client/contract/store.ts`, `packages/bizsim-pack/src/client/contract/studio-store.ts`, `packages/bizsim-pack/src/cockpit/process.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/lib/read.ts`, `tests/cli/commands.spec.ts`, `tests/contracts/cockpit-documents.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/cockpit/cockpit-process.spec.ts`, `tests/lib/delivery/pack.e2e.ts`, `tests/lib/gates/artifact-gates.spec.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: rule drift (an evidence check read as a substring) / attribution (a shell write resolved against the wrong directory)
- 选层理由: the defect needs a real session log and the gate's own attribution, so the regression drives `runGate('pev')` over a committed v4 log shape; a unit test on the tokenizer alone would miss the gate wiring.
- 台阶: 3
- 实际跑了什么: `pnpm typecheck` (PASS); `pnpm exec vitest run --config vitest.config.ts --project node tests/lib/gates tests/lib/evidence tests/hitl` (26 files, 350 tests); `pnpm verify:fast`.
- 证据坐标: `tests/lib/gates/gates.spec.ts` (`checkPev fails when Lead session mutates VALIDATE.md via bash workdir or cd into lane`)
- 先红检查: `a bash write of VALIDATE.md must fail the pev gate (workdir)` failed before the fix; the same command passes after; `pnpm backlog:prove-red BUG-741` RED → GREEN recorded in the card.
- 未执行的检查: full `pnpm test` lanes and `test:coverage` / `test:mutants` (CI/release owns them); `pack-install` and `pack-artifact` (skipped by `verify:fast`)

## Deviation Register

- shared reader: the fence's private tokenizer moved to `src/lib/shell.ts` so the gate and the fence cannot read a command differently; the fence's behaviour is unchanged (its test corpus still passes).

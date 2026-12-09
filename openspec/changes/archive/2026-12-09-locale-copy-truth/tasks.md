# Tasks

- [x] 1.1 `cases.notRun` and the two call sites use `fill` (BUG-695)
- [x] 1.2 Dissent label, PEV summary, reliability clause, readiness badge, document action, verdicts (BUG-696..700, 703)
- [x] 1.3 `relativeTime` resolves the copy locale (BUG-701)
- [x] 1.4 The empty-case hint loses its stray spaces (BUG-702)
- [x] 1.5 Red/green: `tests/contracts/locale-copy-truth.spec.ts` (9 tests)

## Delivery Record

- 外部行为: the nine sentences render as one template in both languages and the relative clock matches the copy.
- 影响面: `packages/bizsim-pack/src/client/cases/cases.tsx`, `packages/bizsim-pack/src/client/process/process.tsx`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/format.ts`, `tests/contracts/locale-copy-truth.spec.ts`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: ui copy drift (a sentence a reader cannot parse; mixed-language time)
- 选层理由: the client suite renders the exact strings; a browser probe would add a process without a new shape.
- 台阶: 1
- 实际跑了什么: `pnpm typecheck`; `pnpm lint`; `pnpm test`; `pnpm verify:fast`; `pnpm backlog:prove-red` per card
- 证据坐标: `tests/contracts/locale-copy-truth.spec.ts` (9 tests)
- 先红检查: reverse-applying the copy patch makes each named test fail
- 未执行的检查: `pnpm test:mutants` (no mutant entry)

## Deviation Register

- none: display strings corrected; the six host dictionaries stay a documented
  product decision, not part of this fix.

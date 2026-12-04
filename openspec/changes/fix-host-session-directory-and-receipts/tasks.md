# Tasks

## 1. Host Session Directory, Binding, and Receipt Isolation

- [x] 1.1 Add red regression tests in `tests/lib/host/host-directory.spec.mjs` (BUG-477), `tests/lib/host/host-workspace.spec.mjs` (BUG-509), and `tests/lib/host/host-receipt.spec.mjs` (BUG-490) and confirm RED first.
- [x] 1.2 Delegate `sessionDirectoryOf` (`packages/bizsim-pack/src/index.js`) solely to `resolveRunForSession`, guard `persistedCanon === null` in dormant `enterSession` (`packages/bizsim-pack/src/host/workspace.mjs`), and move `readState`/`makePresentReceipt` inside per-entry `try/catch` in `recordPresentEvent` (`packages/bizsim-pack/src/host/receipts.mjs`).
- [x] 1.3 Run `host-*.spec.mjs`, `tests/hitl/*.spec.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `pnpm test:census -- --update`, `pnpm verify:fast`, and `pnpm backlog:prove-red` on all 3 cards.

## 2. Sighting

- [x] 2.1 Real entry: `sessionDirectoryOf` resolves owned run when `workingDirectory.get` returns `<ws>`; dormant `enterSession` refuses mismatched `persistedBound`; `recordPresentEvent` records good receipts after a corrupt entry.
- [x] 2.2 Falsifier: reverse patch for each bug fails its respective `tests/lib/host/*.spec.mjs` regression via `pnpm backlog:prove-red`.

## Delivery Record

- 外部行为: `sessionDirectoryOf` resolves only real run directories (`isRunDir` -> `owner` -> `single`), dormant `enterSession` refuses mismatched persisted bindings, and `recordPresentEvent` isolates per-entry `readState`/`makePresentReceipt` failures.
- 影响面: `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/host/receipts.mjs`, `tests/lib/host/host-directory.spec.mjs`, `tests/lib/host/host-workspace.spec.mjs`, `tests/lib/host/host-receipt.spec.mjs`, `tests/lib/host/host-trace-log.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: protocol / host session directory & receipt isolation
- 选层理由: `tests/lib/host/*.spec.mjs` exercise `sessionDirectoryOf`, `enterSession`, and `recordPresentEvent` in-process against real run bundles and DSH AgentLoop (`dsh-agent-loop-host.spec.mjs`).
- 台阶: 2
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/lib/host/*.spec.mjs tests/hitl/*.spec.mjs tests/contracts/host-*.spec.mjs tests/contracts/dsh-*.spec.mjs tests/contracts/defensive-coverage.spec.mjs`, `pnpm verify:fast`, `pnpm backlog:prove-red` x3
- 证据坐标: `tests/lib/host/host-directory.spec.mjs`, `tests/lib/host/host-workspace.spec.mjs`, `tests/lib/host/host-receipt.spec.mjs`, `tests/lib/host/dsh-agent-loop-host.spec.mjs`, `tests/lib/host/host-trace-log.spec.mjs`
- 先红检查: All 3 regressions confirmed RED before implementation (`host-directory`: returned ws path; `host-receipt`: threw `invalid phase: BOGUS_PHASE`; `host-workspace`: `mismatched.error` was `undefined`).
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants` (deferred to final settlement)

## Deviation Register

- none: scoped strictly to `src/index.js`, `src/host/workspace.mjs`, and `src/host/receipts.mjs`.

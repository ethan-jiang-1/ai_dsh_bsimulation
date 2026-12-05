# Tasks

## 1. Tooling Unblocker & Real DSH TS Boundary

- [x] 1.1 Add multi-runner dispatch (`.vitest.ts`, `dom-replay.mjs --only`) tests in `tests/checks/backlog/prove-red.test.mjs` and negative TS/strict-icon tests in `tests/contracts/dsh-client-contracts.spec.mjs`
- [x] 1.2 Implement `tools/backlog/prove-red.mjs` multi-runner (with regex-escaped `-t`/pattern filters and skipped-only guard) + `probes/analyze/escape-rate.mjs` `dom-replay` lane classification, `checks/types/` TS bridge, `dsh-client-contracts.spec.mjs` expansion (`conversation`, `sessions`, `workspaces`, `workspaceFiles`, `ts.createProgram`), and `setStrictPrimitivesCheck` in `packages/bizsim-pack/src/client/dsh-primitives.mjs`

## 2. Cross-Cutting Invariant Matrices & Pre-Merge Contract

- [x] 2.1 Implement real-React disk-matrix parity oracle `cockpit-surface-parity.spec.mjs`
- [x] 2.2 Expand `tests/contracts/dsh-whole-client.vitest.ts` with 4 real-66-plugin interaction journeys (enabling `setStrictPrimitivesCheck(true)`)
- [x] 2.3 Upgrade `probes/e2e/dom-replay.mjs` with `--only <view>` and `surfaceMatrix` (390×820 & 1280×800 geometry + `DshInput` + `AskOptions` keyboard focus/`Escape`), and wire path-scoped `pnpm test:page` in `tools/dev/hooks/pre-push`
- [x] 2.4 Update `openspec/schemas/bizsim/templates/design.md` and `docs/engineering/testing.md`, rebuild `client.js`, update `suite-census.json`, and run verification

## 3. Sighting

- [x] 3.1 Real entry: run `pnpm test:spec`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm verify:fast`, and `pnpm openspec:check`
- [x] 3.2 Falsifier: verify negative controls (bad DSH TS probe, unknown `dshIcon`, unknown `dom-replay --only`, escaped `vitest -t` parentheses filter) fail/execute as expected

## Delivery Record

- 外部行为: `pnpm backlog:prove-red` executes `.vitest.ts` (with regex-escaped `-t` and non-empty execution guard) and `probes/e2e/dom-replay.mjs --only <view>`; `tests/contracts/dsh-client-contracts.spec.mjs` compiles real `vendor/dsh` `.d.ts` contracts in-process via `ts.createProgram`; `packages/bizsim-pack/src/client/dsh-primitives.mjs` exports `setStrictPrimitivesCheck` (`false` default in prod, `true` in `dsh-whole-client.vitest.ts`); `cockpit-surface-parity.spec.mjs` verifies 11 disk cases × 2 locales via real React SSR; `dsh-whole-client.vitest.ts` runs 6 real-66-plugin journeys; `probes/e2e/dom-replay.mjs` runs 5 views including `surfaceMatrix` (`390×820` + `1280×800`) and `tools/dev/hooks/pre-push` runs `pnpm test:page` on `client`/`cockpit` diffs.
- 影响面: `tools/backlog/prove-red.mjs`, `probes/analyze/escape-rate.mjs`, `tests/checks/backlog/prove-red.test.mjs`, `checks/types/tsconfig.client-bridge.json`, `checks/types/dsh-client-bridge.d.ts`, `checks/README.md`, `docs/engineering/surfaces.md`, `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-client-contracts.spec.mjs`, `tests/contracts/cockpit-surface-parity.spec.mjs`, `tests/contracts/README.md`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`, `tools/dev/hooks/pre-push`, `openspec/schemas/bizsim/templates/design.md`, `docs/engineering/testing.md`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: verification tooling blindspot, DSH TS contract mismatch, cross-surface UI projection drift, 390px/keyboard layout regression
- 选层理由: `ts.createProgram` + real React SSR parity live in `*.spec.mjs` (ms, browser-free); 66-plugin interactions run in `dsh-whole-client.vitest.ts`; real layout/focus geometry runs in single-Chrome `dom-replay.mjs`
- 台阶: 1-4
- 实际跑了什么: `pnpm build:client`, `pnpm test:census`, `pnpm test:client:whole` (6/6 pass), `node checks/test/run-whole-client.mjs -t "...\(BUG-548/549/574/591\)"` (1 passed | 5 skipped), `pnpm test:page` (5/5 views pass in `chromeSpawns: 1`), `node probes/e2e/dom-replay.mjs --only surfaceMatrix` (pass 390×820 + 1280×800), `node --test tests/checks/backlog/prove-red.test.mjs tests/checks/analyze/escape-rate.test.mjs tests/contracts/doc-structure.spec.mjs`, `pnpm verify:fast`, `pnpm openspec:check`
- 证据坐标: `tests/contracts/dsh-client-contracts.spec.mjs`, `tests/contracts/cockpit-surface-parity.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`, `tests/checks/backlog/prove-red.test.mjs`
- 先红检查: `node checks/test/run-whole-client.mjs -t "...(BUG-548/549/574/591)"` exited with 6 skipped before `escapeRegex` and ran 1 passed after; `node probes/e2e/dom-replay.mjs --only unknown-view` exited 1; negative TS bridge probes and strict unknown `dshIcon` throw in `dsh-client-contracts.spec.mjs`; `doc-structure.spec.mjs` caught `Forty-six !== Forty-seven` before `tests/contracts/README.md` update
- 未执行的检查: `pnpm export-dist`, `pnpm test:mutants` (`pnpm test:mutants --record-baseline`), `pnpm test:coverage`, and `pnpm verify --strict-warnings` run immediately post-commit on clean HEAD per `AGENTS.md` settle protocol (prior pre-settle `pnpm test` ran 2388 cases with 2384 pass, failing only the 3 digest checks awaiting post-commit settle and the fixed `doc-structure` count).

## Deviation Register

- none: all changes landed inside the declared Issue 1 scope without modifying `vendor/dsh/` or relaxing `checks/quality/coverage-baseline.json`.

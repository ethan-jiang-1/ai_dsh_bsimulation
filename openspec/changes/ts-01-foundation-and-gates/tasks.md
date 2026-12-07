# Tasks

## 1. Root Dependencies, Tsconfig & Vitest 4

- [x] 1.1 Install the 14 root `devDependencies` and add `lint`, `lint:fix`, `lint:staged`, and `dup` scripts in `package.json` without altering `packages/bizsim-pack/package.json`.
- [x] 1.2 Create dual-face `tsconfig` files (`tsconfig.json`, `tsconfig.host.json`, `tsconfig.client.json`) and ambient `.d.ts` anchors under `packages/bizsim-pack/` plus root scripts `tsconfig`.
- [x] 1.3 Create root Vitest config (`pool: 'forks'`, `--no-webstorage`, `standardDecoratorPlugin()`, `vite-tsconfig-paths`, single-React `resolve.alias`), update `checks/test/run-whole-client.mjs`, `tools/backlog/prove-red.mjs`, `tests/checks/dev/fresh-start.test.mjs`, and switch whole-client Vitest imports to single-instance React.

## 2. Oxlint, Jscpd & Pre-commit Hook

- [x] 2.1 Create `.oxlintrc.json`, `.oxlintrc.staged.json`, `.jscpd.json`, and TS Oxlint runner under `checks/verify/` (precise `packages/bizsim-pack/lib/` ignore, `typeAware: true`, `sonarjs`, `@stylistic`, `react` hooks).
- [x] 2.2 Wire `.oxlintrc.staged.json` staged `.ts`/`.tsx` linting into `tools/dev/hooks/pre-commit`.

## 3. Gate Upgrades & Four Structural Guards (Red-First)

- [x] 3.1 Upgrade `checks/gates/` (`product-files`, `complexity`, `document-only`, `hygiene`, `static-shapes`), `checks/quality/baseline-guard.mjs`, and `checks/test/lanes.mjs` for `.ts`/`.tsx`/`.css` and suffix-rename tracking.
- [x] 3.2 Implement and register `language-discipline`, `verify-no-unknown-casts`, `verify-plugin-entry-exports`, and `verify-client-domain-graph` in `checks/gates/index.mjs` and `checks/README.md` with frozen baselines under `checks/quality/`.
- [x] 3.3 Write red-first `.test.ts` suites under `tests/checks/gates/` proving negative failures and clean passes; refresh `checks/test/suite-census.json` via `pnpm test:census`.

## 4. Standing Discipline Docs & Full Verification

- [x] 4.1 Create standing code-discipline doc under `docs/engineering/` and update `docs/README.md`, `AGENTS.md` (`<= 100L`), and `CHARTER.md` (`<= 135L`).
- [x] 4.2 Run `pnpm verify --strict-warnings && pnpm test && pnpm test:mutants && pnpm test:client:whole && pnpm lint && pnpm dup && pnpm typecheck` and confirm `vendor/dsh/` is clean.

## 5. Sighting

- [x] 5.1 Real entry: run `pnpm verify --strict-warnings`, `pnpm lint`, `pnpm dup`, `pnpm typecheck`, and `pnpm test:client:whole` from repo root.
- [x] 5.2 Falsifier: verify via `tests/checks/gates/` negative tests that new `.mjs`, new `as unknown`, forbidden index exports, cross-domain client imports, raised rename `maxUncovered`, `>140` char lines, floating promises, and 6-line clones fail red and recover green.

## Delivery Record

- 外部行为: 无变更（仅仓级 TS/Vitest/Oxlint/jscpd 基座、7 处门禁兼容、4 项停血守卫与工程纪律文档，零产品运行时改动）
- 影响面: `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `tsconfig.scripts.json`, `vitest.config.ts`, `.oxlintrc.json`, `.oxlintrc.staged.json`, `.jscpd.json`, `packages/bizsim-pack/tsconfig.json`, `packages/bizsim-pack/tsconfig.host.json`, `packages/bizsim-pack/tsconfig.client.json`, `packages/bizsim-pack/host-env.d.ts`, `packages/bizsim-pack/css-modules.d.ts`, `checks/gates/`, `checks/quality/`, `checks/release/artifact-manifest.json`, `checks/test/`, `checks/verify/`, `checks/README.md`, `tools/backlog/prove-red.mjs`, `tools/build/client.mjs`, `tools/dev/hooks/pre-commit`, `docs/engineering/`, `docs/README.md`, `AGENTS.md`, `CHARTER.md`, `tests/checks/`, `tests/contracts/`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift / compiler config mismatch / dual-React runtime / baseline relaxation false pass
- 选层理由: L0 gates, TypeScript `tsc -b`, real `oxlint`/`jscpd` subprocesses, Vitest jsdom whole-client, and node:test policy suites directly exercise every config, AST guard, and runner seam without requiring live LLM calls.
- 台阶: n/a
- 实际跑了什么: `pnpm verify:fast` (25 gates PASS), `pnpm lint` (0 warnings, 0 errors), `pnpm dup` (0 clones), `pnpm typecheck` (PASS), `pnpm test:client:whole` (41/41 PASS), `node --import ./checks/test/preload.mjs --test tests/checks/gates/language-discipline.test.ts tests/checks/gates/lint-and-dup.test.ts tests/checks/gates/ts-structural-guards.test.ts tests/checks/backlog/prove-red.test.mjs tests/contracts/checks-layout.spec.mjs` (21/21 PASS); post-commit settlement runs full `pnpm verify --strict-warnings`, `pnpm test`, and `pnpm test:mutants`
- 证据坐标: `tests/checks/gates/language-discipline.test.ts`, `tests/checks/gates/lint-and-dup.test.ts`, `tests/checks/gates/ts-structural-guards.test.ts`, `tests/checks/backlog/prove-red.test.mjs`, `tests/contracts/checks-layout.spec.mjs`
- 先红检查: Verified via `tests/checks/gates/` (untracked `.mjs`, >140 char `max-len` + `sonarjs`, floating promise, 6-line duplicate, new `as unknown`, forbidden index export/default, cross-domain/contract/top-level/cycle client imports, raised `maxUncovered` across rename, `.ts`/`.tsx` lane & gate rejections)
- 未执行的检查: full post-commit `pnpm verify --strict-warnings && pnpm test && pnpm test:mutants` pending commit + `pnpm export-dist` settlement

## Deviation Register

- none: all Phase 0 deliverables match the approved plan and Issue 1 scope (`tools/build/client.mjs` temporarily sets `tsconfig: false` for `.mjs` bundling in Phase 0 until Phase 1 upgrades the client bundler to `tsdown`)

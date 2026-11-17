# Tasks

## 1. Reproduce and land the inheritance

- [x] 1.1 Red test first: `tests/lib/host/host-credentials.spec.mjs` mounts the
  real `credentials-local` provider and the real host entry; it failed with
  `the fresh home must resolve the user environment credential: false !== true`.
- [x] 1.2 Implementation: `packages/bizsim-pack/src/host/credentials.mjs` plus the
  deferred install in `packages/bizsim-pack/src/index.js`.
- [x] 1.3 Docs and decision entry: guide 63, README, pack README, CHANGELOG,
  `docs/decisions.md`, regenerated `_dist/安装手册.md`.

## 2. Sighting

- [x] 2.1 Real entry: a person (or an agent) starts `dsh --profile bizsim` on a
  brand-new `DSH_HOME`; the store gained the eight references from `~/.dsh` and a
  CDP page check of the same URL returned `onboarding: false` (before the fix the
  same check returned `onboarding: true`, text 「开始使用」).
- [x] 2.2 Falsifier: removing the `ctx.inject(['credentials'], …)` install makes
  the permanent regression red again (`pnpm backlog:prove-red` shows RED then
  GREEN).

## Delivery Record

- 外部行为: a fresh DSH home resolves the user environment's model credential at
  boot; the Web client renders no "Add API key" step. A configured reference is
  never overwritten, sign-in records are not copied, and the copy never blocks a
  boot.
- 影响面: `packages/bizsim-pack/src/host/credentials.mjs` (new),
  `packages/bizsim-pack/src/index.js`, `tests/lib/host/host-credentials.spec.mjs`
  (new), `checks/quality/coverage-baseline.json`,
  `checks/test/suite-census.json`, `docs/guides/63-dev-environment.md`,
  `README.md`, `packages/bizsim-pack/README.md`,
  `packages/bizsim-pack/CHANGELOG.md`, `docs/decisions.md`, `docs/home.md`,
  `tools/release/export-dist.mjs`, `checks/release/profile-smoke.mjs`,
  `checks/test/preload.mjs`, `checks/quality/coverage-baseline.json`,
  `package.json`, `pnpm-lock.yaml`, `_dist/安装手册.md`,
  `checks/release/artifact-manifest.json`.
- 验收面: L0, L1
- 证据等级: deterministic test, controlled observation
- 实际跑了什么: `pnpm verify` (21 gates PASS, including `pack-artifact` and
  `pack-install`); `pnpm verify:fast` (19 gates PASS); `node --test
  tests/lib/host/*.spec.mjs` (48 pass, including this change's 18);
  `pnpm backlog:prove-red` (RED then GREEN); three real boots (fresh home, a
  record-only home re-booted, the dev home after deleting the hand copy) with a
  CDP page check on two of them.
- 证据坐标: `runtime/tmp/boot-fresh` (throwaway home; the tracked evidence is the
  test and the commands in `_backlog/bugs/BUG-095-fresh-home-credential-inheritance.md`).
- 先红检查: `tests/lib/host/host-credentials.spec.mjs` — red before the module,
  green after.
- 未执行的检查: `pnpm test` (the whole suite) — a concurrent session's
  uncommitted `tests/contracts/doc-contract.spec.mjs` trips the lane grammar and
  the runner exits before running anything; the host lane was run file by file
  instead. A keyed model turn was not run: no provider call is needed to prove
  the credential resolves, and the page check reads the same readiness the client
  does.

## Deviation Register

- none: no deliberate deviation from the proposal or the deployment spec.

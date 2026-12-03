# Tasks

## 1. Align setup --create ordering with deployment spec

- [x] 1.1 Update `tests/cli/setup-boundaries.e2e.mjs` to assert that `bsim setup --create` with a fake/empty profile lacking `dsh-bizsim-pack` exits non-zero and leaves no created workspace directory (RED before code fix).
- [x] 1.2 Update `packages/bizsim-pack/scripts/bsim/commands/setup.mjs` to run read-only `assertWorkspaceBoundary` before `ensureDirectory(home)` and defer `assertWorkspace(..., { create: true })` until after pack/CLI/skill preflight checks pass.
- [x] 1.3 Run `tests/cli/setup-boundaries.e2e.mjs`, `tests/cli/setup.e2e.mjs`, `pnpm openspec:check`, and `pnpm verify:fast`.

## 2. Sighting

- [x] 2.1 Real entry: `bsim setup --home <h> --profile bizsim --workspace <new-ws> --create --dsh <fake-dsh>` on a profile without `dsh-bizsim-pack` exited non-zero without creating `<new-ws>`, while `setup.e2e.mjs` verified valid `--create` still creates `<new-ws>` and writes `setup.json`.
- [x] 2.2 Falsifier: keeping `assertWorkspace(..., { create: true })` before the profile check turned `tests/cli/setup-boundaries.e2e.mjs` red (`true !== false`).

## Delivery Record

- 外部行为: `bsim setup --create` validates workspace boundaries read-only before touching `home` and creates the `--workspace` directory only after profile, `dsh-bizsim-pack`, `cli.mjs`, and preset `SKILL.md` preflight checks pass; failed setups leave no created workspace.
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`, `tests/cli/setup-boundaries.e2e.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: CLI exit / persistence (workspace directory left behind on failed setup)
- 选层理由: `bsim setup` executes CLI flag/home/profile preflight and spawns `dsh`; `tests/cli/setup-boundaries.e2e.mjs` is the minimal real CLI seam that exercises `--create` ordering across profile failure.
- 台阶: 2
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/cli/setup-boundaries.e2e.mjs tests/cli/setup.e2e.mjs` (38/38 pass); `pnpm openspec:check` & `pnpm verify:fast`
- 证据坐标: `tests/cli/setup-boundaries.e2e.mjs :: a failed profile or missing-pack check leaves no created workspace`; `tests/cli/setup.e2e.mjs :: setup --create makes a missing workspace and refuses without it`
- 先红检查: `node --import ./checks/test/preload.mjs --test tests/cli/setup-boundaries.e2e.mjs` failed 1/3 (`failed profile check must not leave the created workspace: true !== false`) before editing `setup.mjs`
- 未执行的检查: full `pnpm test` (`--all`) and `pnpm verify` (pack-artifact/pack-install) deferred to post-batch or final verification

## Deviation Register

- none: aligns implementation and test with existing `platform/deployment` spec via `x-conforms-to`

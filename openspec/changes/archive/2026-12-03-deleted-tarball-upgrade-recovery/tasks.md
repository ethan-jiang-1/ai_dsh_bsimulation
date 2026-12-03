# Tasks

## 1. Warn on missing local pack source and document recovery

- [x] 1.1 Add RED test in `tests/cli/doctor-checks.e2e.mjs` asserting `pack-source` warning when `dependencies['dsh-bizsim-pack']` points to a missing `file:` tarball and `PASS` when the tarball exists.
- [x] 1.2 Implement `pack-source` check in `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` and document `remove` → `add` recovery in `_dist/安装手册.md`, `docs/distribution/contract.md`, and `packages/bizsim-pack/README.md`.
- [x] 1.3 Run `tests/cli/doctor-checks.e2e.mjs`, `tests/cli/setup.e2e.mjs`, `pnpm openspec:check`, and `pnpm verify:fast`.

## 2. Sighting

- [x] 2.1 Real entry: `bsim doctor --home <h> --profile bizsim --no-port --json` emits `pack-source` warning with `dsh plugin --profile bizsim remove dsh-bizsim-pack` when the `file:` tarball is deleted, and `PASS` when present.
- [x] 2.2 Falsifier: deleting `pack-source` in `doctor.mjs` fails `tests/cli/doctor-checks.e2e.mjs` (`undefined !== true`).

## Delivery Record

- 外部行为: `bsim doctor` 在 profile `dependencies['dsh-bizsim-pack']` 指向缺失的本地 `file:`/`link:` 源时输出 `WARN` 级 `pack-source` 检查与 `remove` 恢复指令（不阻断运行时）；`_dist/安装手册.md`、`docs/distribution/contract.md` 与 `packages/bizsim-pack/README.md` 同步补全旧本地 `.tgz` 被删后的 `remove` → `add` 恢复步骤。
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `_dist/安装手册.md`, `docs/distribution/contract.md`, `packages/bizsim-pack/README.md`, `tests/cli/doctor-checks.e2e.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: CLI doctor diagnostic / upgrade recovery doc drift
- 选层理由: `tests/cli/doctor-checks.e2e.mjs` runs real `bsim doctor --json` against profile manifests on disk.
- 台阶: 2
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/cli/doctor-checks.e2e.mjs tests/cli/setup.e2e.mjs` (39/39 pass); `pnpm openspec:check`; `pnpm verify:fast`
- 证据坐标: `tests/cli/doctor-checks.e2e.mjs :: doctor warns with remove-before-add guidance when file: tarball dependency is missing on disk`
- 先红检查: `node --import ./checks/test/preload.mjs --test tests/cli/doctor-checks.e2e.mjs` failed 1/4 (`existing file: tarball must pass pack-source: undefined !== true`) before editing `doctor.mjs`
- 未执行的检查: full `pnpm test` (`--all`) and `pnpm verify` (pack-artifact/pack-install) deferred to final verification

## Deviation Register

- none

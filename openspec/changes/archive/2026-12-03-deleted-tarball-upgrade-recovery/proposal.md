# Proposal: deleted-tarball-upgrade-recovery

## Why

After installing a local `.tgz` via `dsh plugin --profile <p> add <old.tgz>`, deleting `<old.tgz>` leaves `bsim doctor` reporting clean PASS while `dsh plugin --profile <p> add <new.tgz>` fails inside DSH/pnpm with `ENOENT` (exit 254). Although `_dist/安装手册.md` advises keeping the old tarball, neither the docs nor `bsim doctor` cover the recovery path (`remove` before `add`) or warn when a profile's `file:`/`link:` tarball path is missing.

## 可观察断言

- 入口: `bsim doctor --home <h> --profile <p> --no-port --json` 与 `_dist/安装手册.md` §八
- 看到: 当 profile `package.json` 的 `dependencies['dsh-bizsim-pack']` 指向已从磁盘删除的本地 `file:`/`link:` 路径时，`bsim doctor` 输出 `WARN` 级 `pack-source` 检查项并提示先 `dsh plugin --profile <p> remove dsh-bizsim-pack` 再 `add`（同时保持 `doctor` 运行时检查 `ok: true`）；分发手册与 README 同步写明该恢复分支。
- 反例: 若 `doctor.mjs` 不检测缺失 `file:` tarball，则 `tests/cli/doctor-checks.e2e.mjs` 中 `pack-source` 警告断言立即失败。

## What Changes

- `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`: inspect `manifest.dependencies['dsh-bizsim-pack']`; when it is a `file:` or `link:` spec whose local target is missing on disk, emit a non-fatal `warning` (`pack-source`) naming `dsh plugin --profile <p> remove dsh-bizsim-pack`.
- `_dist/安装手册.md`, `docs/distribution/contract.md`, `packages/bizsim-pack/README.md`: document the `remove` → `add <new.tgz>` recovery command if the previously installed local tarball was deleted.
- `openspec/specs/platform/deployment/spec.md`: add the `pack-source` missing-local-source warning rule to `Doctor reports environment readiness and data inventory`.
- 明确不做：不修改 `vendor/dsh`；不把缺失旧 tarball 升级为阻断运行时的 `error`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/deployment`: `Doctor reports environment readiness and data inventory` adds a non-fatal `warning` when a profile's `file:`/`link:` `dsh-bizsim-pack` dependency source is missing on disk.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `_dist/安装手册.md`, `docs/distribution/contract.md`, `packages/bizsim-pack/README.md`, `tests/cli/doctor-checks.e2e.mjs`
- Compatibility: non-breaking; adds an advisory `warning` check (`pack-source`) only for `file:`/`link:` specs
- Acceptance: `tests/cli/doctor-checks.e2e.mjs`, `tests/cli/setup.e2e.mjs`, `pnpm openspec:check`, `pnpm verify:fast`

## Decomposition

- source_issue: `2026-12-03-local-tarball-upgrade-deleted-tarball-contract`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 单一能力 `platform/deployment` 的诊断提示与分发手册补全。
- not_split_because: `doctor` 预警与手册恢复命令针对同一个“旧本地 tarball 已被删”问题。
- landing_order: deleted-tarball-upgrade-recovery

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`
- seam: distribution
- bounded question: 本地 `.tgz` 被删后，`bsim doctor` 与升级手册应如何提示与恢复？
- adjacent contracts: `platform/distribution`
- evidence seam: `tests/cli/doctor-checks.e2e.mjs`
- not in scope: `vendor/dsh`
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`
- discovery entry: `bsim doctor`, `_dist/安装手册.md`
- earliest capture layer: `tests/cli/doctor-checks.e2e.mjs`

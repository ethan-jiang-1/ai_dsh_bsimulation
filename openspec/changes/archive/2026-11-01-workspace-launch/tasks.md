# Tasks

## 1. Launch and readback

- [x] 1.1 `bsim start` with `--dry-run` and signal/exit propagation; verified by `tests/cli/start.test.mjs` 3/3.
- [x] 1.2 `doctor --data` prints workspace and run-set rows when the record has one; verified by `tests/cli/setup-data.test.mjs` 15/15.

## 2. Distribution face

- [x] 2.1 Rewrite the manual template in `checks/release/export-dist.mjs` to the workspace model; verified by regenerating `_dist/安装手册.md`.
- [x] 2.2 Bump both manifests to 0.2.0 and regenerate the tarball + manual; verified by the release gate.
- [x] 2.3 Rewrite `README.md` around pack → profile → workspace; verified by the doc contracts.

## 3. Closeout

- [x] 3.1 Run `pnpm verify`, `pnpm test`, and fill the Delivery Record from actual output.

## Delivery Record

- 外部行为: `bsim start` resolves the workspace (`--workspace` → `BSIM_WORKSPACE` → setup record → ancestor) and execs the native profile with `BSIM_WORKSPACE`; `doctor --data` lists workspace and run-set rows; `README` and the generated manual describe the workspace model; the repository is versioned 0.2.0.
- 影响面: `scripts/bsim/commands/start.mjs` (new), `commands/doctor.mjs`, `checks/release/export-dist.mjs`, both `package.json` versions, `_dist/安装手册.md`, `README.md`.
- 实际跑了什么: `tests/cli/start.test.mjs` 3/3; `tests/cli/setup-data.test.mjs` 15/15; `tests/contracts/doc-contract.test.mjs` 15/15; `node checks/release/export-dist.mjs` produced `dsh-bizsim-pack-0.2.0.tgz` + the new manual; `pnpm verify` 13 gates PASS; `pnpm test` 788 pass / 0 fail.
- 未执行的检查: a literal Quick start run on a clean temporary home (commands composed from tested primitives), the page onboarding (`workspace-entry`), and the sandbox write boundary (no backend on this host).

## Deviation Register

- none: the start command, doctor rows, and documents landed in the same round before the change directory existed; this change was opened immediately after to give them their carrier, and no behaviour changed during that step.

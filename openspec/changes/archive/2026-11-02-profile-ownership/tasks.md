# Tasks

## 1. Red tests

- [x] 1.1 `setup` with the pack absent fails before writing and leaves the profile patch byte-identical.
- [x] 1.2 `setup` with the pack installed leaves the profile patch byte-identical and records the workspace.
- [x] 1.3 `setup --install/--from-tarball/--link/--profile-mode/--confine-workspace` fails with the host command and writes nothing.
- [x] 1.4 `uninstall` leaves the profile patch byte-identical; `--legacy-rows` removes the four matching rows and is idempotent.
- [x] 1.5 The release smoke runs uninstall + `dsh plugin remove` and asserts no product row remains.

## 2. Implementation

- [x] 2.1 Rewrite `setup.mjs`: keep `ensureWebProfile`, preflight roster + installed dir, drop mode/rows/install, record `cli` instead of `binDir`.
- [x] 2.2 Rewrite `uninstall.mjs`: record-only by default, `--legacy-rows` for the four 0.3.x rows.
- [x] 2.3 Drop the dedicated/shared and confinement checks in `doctor.mjs`; keep the roster, identity, workspace, port and one-of-two checks.

## 3. Docs and spec

- [x] 3.1 Update 66, 68, the pack README, the manual generator and the upgrade notes; document `--legacy-rows`.
- [x] 3.2 Update `docs/spec-trace.md`; remove the four deleted requirements and add the new proofs.

## 4. Delivery

- [x] 4.1 Run `pnpm verify`, `pnpm test`, and the focused setup/uninstall tests; record the commands.
- [x] 4.2 Add the decision line (D94), check the tasks, archive.

## Delivery Record

- 外部行为: `bsim setup` 记录已安装的部署，不再装包/建 profile/写 profile patch；`bsim uninstall` 默认只删部署记录，`--legacy-rows` 清 0.3.x 四行；`doctor` 不再有 dedicated/shared、confinement、lead/zh WARN。
- 影响面: `deployment` spec（4 删 2 改）、setup/uninstall/doctor/env、profile-smoke、setup/uninstall/commands-errors/setup-doctor-boundaries/setup-data 测试、66/68/pack README/manual。
- 实际跑了什么: `pnpm verify` 的 pack-install/profile-smoke（含 uninstall→remove、patch 字节不变、case 保留）；`node --test tests/cli/setup.test.mjs tests/cli/uninstall.test.mjs` 全绿；`pnpm test` 全量回归（见收尾记录）。
- 未执行的检查: 真模型 turn 未跑；0.3.x 真实 profile 的 `--legacy-rows` 只在本机 fixture 上验证。

## Deviation Register

- 没有引入 `Config.volatile()` 设置页：本轮只移除第二个写者，不新增设置面；Lead 由客户端 `agentPreset` 选择，locale/Trajectory 由用户设置。落点：`docs/guides/68-distribution.md` 的 deviations 表。

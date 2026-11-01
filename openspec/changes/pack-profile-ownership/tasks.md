# Tasks

## 1. Setup claims only a product-owned profile

- [x] 1.1 Red: `tests/cli/setup.test.mjs` adds a shipped-`web` case (patch byte-identical, record shared), a custom-name case (shared unless `--profile-mode dedicated`), and an explicit-shared-on-`bizsim` case; `tests/cli/setup-data.test.mjs` stops relying on the empty-patch inference
- [x] 1.2 `detectProfileMode` uses explicit flag -> recorded mode -> product profile name -> shared, and keeps the two legacy branches only where the product's own record and row are present
- [x] 1.3 `docs/guides/66-standalone.md` documents the rule and the one-flag migration; `docs/decisions.md` gains the ownership-evidence line

## 2. Uninstall takes back what setup wrote

- [x] 2.1 Red: `tests/cli/uninstall.test.mjs` covers exact-row removal, edited-row retention, idempotence, and data survival
- [x] 2.2 `profile-patch.mjs` gains a block remover that compares the block text it wrote and leaves the header comments intact
- [x] 2.3 `scripts/bsim/commands/uninstall.mjs` removes the matching rows, calls `removeSetup(home, profile)`, prints the `dsh plugin ... remove` command, and is wired into `cli.mjs` (help + dispatch)
- [x] 2.4 `docs/guides/66-standalone.md` and the generated manual's uninstall section name `bsim uninstall` before `dsh plugin remove`

## 3. Runnable next command and honest surface

- [x] 3.1 `bsim setup` prints the absolute `<binDir>/bsim`; the manual and pack README use it instead of asking for a `PATH` edit
- [x] 3.2 `checks/release/export-dist.mjs` manual text states web-only support and keeps the Desktop refusal sentence; `packages/bizsim-pack/README.md` matches

## 4. Trace and closeout

- [x] 4.1 `docs/spec-trace.md` gains one row per new `deployment` requirement, naming the test that proves it
- [x] 4.2 `pnpm openspec:check`, `pnpm verify`, `pnpm test` run; Delivery Record filled with what actually ran

## Delivery Record

- 外部行为: `bsim setup` 在 shipped `web` profile 上记录 shared，且不改写 `cordis.patch.yml`（字节相同）；dedicated 只在显式 `--profile-mode dedicated`、已记录的 mode、或产品自有 profile 名 `bizsim` 时成立。新增 `bsim uninstall --profile <p>`：删除 setup 写过的三行（文本不一致的行保留并点名）与该 profile 的部署记录，清空后补回 `[]`，并打印 `dsh plugin ... remove` 命令。`bsim setup` 打印解析后的 `bsim:` 绝对路径。手册与 pack README 写明 web-only 与 Desktop 拒绝。
- 影响面: `scripts/bsim/commands/setup.mjs`（mode 证据顺序 + 绝对路径输出）、`scripts/bsim/profile-patch.mjs`（`removeRows` 与空数组根）、`scripts/bsim/env.mjs`（profile patch 读写从 setup 上移为共享 helper）、新增 `scripts/bsim/commands/uninstall.mjs`、`scripts/bsim/cli.mjs`、`docs/guides/66-standalone.md`、`docs/decisions.md` D91、`checks/release/export-dist.mjs`（手册模板）、`packages/bizsim-pack/README.md`、`tests/cli/{setup,setup-data,uninstall}.test.mjs`。
- 实际跑了什么: `node --test tests/cli/uninstall.test.mjs` = 5 pass；`tests/cli/setup.test.mjs` = 22 pass；`tests/cli/setup-data.test.mjs` = 15 pass；`pnpm test` = 808 pass（另有一次全量运行时 cockpit 并发用例因 staging 残留失败，单跑与重跑全量均通过）。真实 pinned CLI（隔离 home）端到端：shipped `web` 上 setup 后 patch 字节相同；dedicated setup → `bsim uninstall` → patch 回到 `[]` → `--dump-config` 组合成功；`dsh plugin remove` 后启动返回 401（无残留 default）。
- 未执行的检查: Desktop 与 Windows/Linux 未跑（本机无 Desktop）；真实 npm 发布属 change 2。
- `pnpm verify`: PASS（13 gates，全程跑过两次：落盘前后各一次）；`pnpm test`: 809 pass。
- Active triggers: T-001…T-0xx 都是产品范围（finance preset、UI、Monte Carlo、非 BP 输入等），与本 change 的 profile 归属/卸载无关，无一触发。

## Deviation Register

- The dedicated/shared contract changed for a profile that relied on the old empty-patch inference (`bizsim-dev` and similar): such a profile is now shared until it passes `--profile-mode dedicated` once. Basis: the inference was the defect. Landing place: `docs/guides/66-standalone.md` limits + D91.
- `tests/cli/setup-data.test.mjs` "a second profile does not inherit the first profile mode" now passes the explicit flag for `acme`; the assertion (modes do not leak) is unchanged.
- The change directory and its implementation landed in one commit instead of an "open" commit followed by a landing commit: the pre-commit hook runs `pnpm verify`, whose artifact gate lists files from the index, and a partial `git commit -- <paths>` uses a temporary index that hides the untracked implementation, so the open commit could not pass. The change is still auditable from proposal to code in `502e59e`.

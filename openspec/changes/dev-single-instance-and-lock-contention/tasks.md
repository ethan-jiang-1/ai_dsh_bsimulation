# Tasks

## 1. Shared dev-instance helper, gui.sh hardening, docs, and tests

- [x] 1.1 Write RED policy/integration tests first in `tests/checks/dev/dev-instance.test.mjs` (covering sandbox `ps` `EPERM` attribution & `gui.sh` reuse, ghost `session.lock` fail-loud & `--reap-ghosts` + isolation guard, PID reuse refusal & missing `lsof`/`ss` degradation, and `printf '%q'` state parsing)
- [x] 1.2 Implement `tools/dev/lib/dev-instance.mjs` and harden `tools/dev/gui.sh` (`check-port`, `check-locks`, `--reap-ghosts`, timeout child cleanup, `safeToSignal` refusal)
- [x] 1.3 Update `tests/checks/dev/fresh-start.test.mjs` (`freshRoot`), `tools/dev/README.md`, `docs/engineering/dev-environment.md`, `tests/checks/README.md`, and run `pnpm test:census` to update `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: ran `bash tools/dev/gui.sh --check` (`launch: ready`) and `node tools/dev/lib/dev-instance.mjs check-locks --home "$PWD/runtime/harness-home" --state "$PWD/runtime/gui.state" --repo-root "$PWD"` on the live repo dev home (read-only; observed `totalFiles: 2, active: [], conflicts: [], hasGhostContention: false`)
- [x] 2.2 Falsifier: `tests/checks/dev/dev-instance.test.mjs` went 6/6 RED before `tools/dev/lib/dev-instance.mjs` and `tools/dev/gui.sh` guards existed (and `checkPidOwnsPort` unit test asserts `ps` `EPERM` without home attribution returns `owned: false, safeToSignal: false`)

## Delivery Record

- 外部行为: 加固 `tools/dev/gui.sh` 并抽出 `tools/dev/lib/dev-instance.mjs`，在沙箱 `ps` 返回 `EPERM` 时安全归因同 `DSH_HOME` 监听实例、冷启动前检测同 home 幽灵 `session.lock` 持锁进程（默认 fail-loud 阻塞，支持 `--reap-ghosts` 定向清理）并在缺工具或 PID 复用未归因时拒绝误杀。
- 影响面: `tools/dev/lib/dev-instance.mjs`, `tools/dev/gui.sh`, `tests/checks/dev/dev-instance.test.mjs`, `tests/checks/dev/fresh-start.test.mjs`, `tools/dev/README.md`, `docs/engineering/dev-environment.md`, `tests/checks/README.md`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: CLI exit / sandbox `ps` `EPERM` health misdiagnosis / ghost `session.lock` contention / PID-reuse miskill
- 选层理由: `tests/checks/dev/` 直接覆盖 `dev-instance.mjs` 注入单测与隔离临时目录中真实 `bash tools/dev/gui.sh` 子进程（含 stub `ps`、`fake-dsh` 与真实 `flock`/fd 持锁进程），是能覆盖沙箱边界与进程信号语义的最低确定性层；更便宜的静态源码检查无法验证 `lsof`/`ps`/信号路径。
- 台阶: n/a
- 实际跑了什么: `pnpm test:census` (239 suites)、`node --import ./checks/test/preload.mjs --test tests/checks/dev/dev-instance.test.mjs tests/checks/dev/fresh-start.test.mjs tests/checks/dev/gui-permission-mode.test.mjs` (34/34 PASS)、`pnpm test:checks` (69 files, 591/591 PASS)、`node --import ./checks/test/preload.mjs --test tests/contracts/checks-layout.spec.mjs tests/contracts/doc-contract.spec.mjs` (36/36 PASS)、`pnpm verify:fast` (21/21 PASS)、`pnpm openspec:check` (PASS)、`bash tools/dev/gui.sh --check`、`node tools/dev/lib/dev-instance.mjs check-locks --home "$PWD/runtime/harness-home" --state "$PWD/runtime/gui.state" --repo-root "$PWD"`
- 证据坐标: `tests/checks/dev/dev-instance.test.mjs` (6/6 PASS)、`tests/checks/dev/fresh-start.test.mjs`、`runtime/reports/verify/2026-12-05T11-28-37-910Z.json`
- 先红检查: 实施前运行 `node --import ./checks/test/preload.mjs --test tests/checks/dev/dev-instance.test.mjs` 6/6 FAIL（`ERR_MODULE_NOT_FOUND`、沙箱 `ps EPERM` 误判 `recorded GUI pid ... is not answering`、幽灵持锁未拦截 `cold start must fail loud when ghost holds session.lock`）
- 未执行的检查: `pnpm test` (`spec`/`e2e`/`entry` lanes deferred to final cross-repo verification), `pnpm verify` (`pack-artifact`, `pack-install` skipped by `verify:fast` — no `packages/bizsim-pack/` changes)

## Deviation Register

- none: all scope matches proposal (`skip_specs: true`, dev tooling/docs/policy tests only).

# Tasks

## 1. Shared dev-instance helper, gui.sh hardening, docs, and tests

- [ ] 1.1 Write RED policy/integration tests first in `tests/checks/dev/` (covering sandbox `ps` `EPERM` attribution & `gui.sh` reuse, ghost `session.lock` fail-loud & `--reap-ghosts` + isolation guard, PID reuse refusal & missing `lsof`/`ss` degradation, and `printf '%q'` state parsing)
- [ ] 1.2 Implement `tools/dev/lib/` dev-instance helper and harden `tools/dev/gui.sh` (`check-port`, `check-locks`, `--reap-ghosts`, timeout child cleanup, `safeToSignal` refusal)
- [ ] 1.3 Update `tests/checks/dev/fresh-start.test.mjs` (`freshRoot`), `tools/dev/README.md`, `docs/engineering/dev-environment.md`, `tests/checks/README.md`, and run `pnpm test:census` to update `checks/test/suite-census.json`

## 2. Sighting

- [ ] 2.1 Real entry: run `bash tools/dev/gui.sh --check` and `check-locks` on the live repo dev home (read-only) and record observed output
- [ ] 2.2 Falsifier: verify the new `tests/checks/dev/` suite fails red if `ps` `EPERM` fallback or `safeToSignal` refusal is removed, and stays green on the hardened implementation

## Delivery Record

- 外部行为: 加固 `tools/dev/gui.sh` 并抽出 `tools/dev/lib/` 共享模块，在沙箱 `ps` 返回 `EPERM` 时安全归因同 `DSH_HOME` 监听实例、冷启动前检测同 home 幽灵 `session.lock` 持锁进程（默认 fail-loud 阻塞，支持 `--reap-ghosts` 定向清理）并在缺工具或 PID 复用未归因时拒绝误杀。
- 影响面: `tools/dev/gui.sh`, `tests/checks/dev/fresh-start.test.mjs`, `tools/dev/README.md`, `docs/engineering/dev-environment.md`, `tests/checks/README.md`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: CLI exit / sandbox `ps` `EPERM` health misdiagnosis / ghost `session.lock` contention / PID-reuse miskill
- 选层理由: `tests/checks/dev/` 直接覆盖 `dev-instance.mjs` 注入单测与隔离临时目录中真实 `bash tools/dev/gui.sh` 子进程（含 stub `ps`、`fake-dsh` 与真实 `flock`/fd 持锁进程），是能覆盖沙箱边界与进程信号语义的最低确定性层；更便宜的静态源码检查无法验证 `lsof`/`ps`/信号路径。
- 台阶: n/a
- 实际跑了什么: 未采集（待实施后回填）
- 证据坐标: 未采集（待实施后回填）
- 先红检查: 未采集（待写红测后回填）
- 未执行的检查: `pnpm test`, `pnpm verify` (`pack-artifact`, `pack-install` skipped by `verify:fast` — no `packages/bizsim-pack/` changes)

## Deviation Register

- none: all scope matches proposal (`skip_specs: true`, dev tooling/docs/policy tests only).

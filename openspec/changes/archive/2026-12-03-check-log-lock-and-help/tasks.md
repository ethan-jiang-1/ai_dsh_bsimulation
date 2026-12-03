# Tasks

## 1. Lock failing check audit writes and align CLI/doc copy

- [x] 1.1 Add RED tests in `tests/cli/concurrency.e2e.mjs` (held `.bsim.lock` blocks/serializes failing `bsim check` audit append while passing `bsim check` exits 0 without waiting) and `tests/cli/surface.e2e.mjs` (`bsim --help` wording).
- [x] 1.2 Update `packages/bizsim-pack/scripts/bsim/commands/check.mjs` to wrap `appendCheckLog` in `withLock`, and update `packages/bizsim-pack/scripts/bsim/cli.mjs` + `docs/architecture/run-state.md`.
- [x] 1.3 Run `tests/cli/concurrency.e2e.mjs`, `tests/cli/surface.e2e.mjs`, `tests/cli/commands.spec.mjs`, `pnpm openspec:check`, and `pnpm verify:fast`.

## 2. Sighting & Independent Review

- [x] 2.1 Real entry: ran `bsim --help` and `bsim check <runDir> --gate basis|structure` under active `.bsim.lock` contention in `tests/cli/concurrency.e2e.mjs` and `tests/cli/surface.e2e.mjs`.
- [x] 2.2 Falsifier: prior to adding `withLock` in `check.mjs`, `bsim check --gate basis` wrote `logs/checks.md` while `.bsim.lock` was held (`BSIM_LOCK_WAIT_MS=60`) and `bsim --help` printed `Checkers are read-only.` (2 RED failures).
- [x] 2.3 Independent subagent review (`seam: gate` guard per `_backlog/AGENTS.md`).

## Delivery Record

- 外部行为: `bsim --help` 与 `docs/architecture/run-state.md` 声明 `state.json` 唯一写手且失败 check 持 `.bsim.lock` 写 `logs/checks.md`；失败 `bsim check` 通过 `withLock(runDir, ...)` 序列化追加 `logs/checks.md`（锁超时仍返回 1 并输出可读锁报错、不写残行），通过 `bsim check` 保持无锁只读。
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/check.mjs`, `packages/bizsim-pack/scripts/bsim/cli.mjs`, `docs/architecture/run-state.md`, `tests/cli/concurrency.e2e.mjs`, `tests/cli/surface.e2e.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: concurrency / contract copy drift
- 选层理由: lock contention across OS processes requires real CLI subprocesses (`tests/cli/concurrency.e2e.mjs`) plus CLI help surface (`tests/cli/surface.e2e.mjs`).
- 台阶: 2
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/cli/concurrency.e2e.mjs tests/cli/surface.e2e.mjs tests/cli/commands.spec.mjs` (59/59 pass); `pnpm openspec:check` & `pnpm verify:fast`
- 证据坐标: `tests/cli/concurrency.e2e.mjs :: failing bsim check acquires writer lock for logs/checks.md while passing check stays lock-free`; `tests/cli/surface.e2e.mjs :: help lists every command`
- 先红检查: `node --import ./checks/test/preload.mjs --test tests/cli/concurrency.e2e.mjs tests/cli/surface.e2e.mjs` failed 2/41 (lock bypassed with `check:basis` appended under held lock; `--help` printed `Checkers are read-only.`)
- 未执行的检查: full `pnpm test` (`--all`) and `pnpm verify` (pack-artifact/pack-install) deferred to final verification

## Deviation Register

- none

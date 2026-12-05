# Tasks

## 1. Read-only dev-incident probe, docs, and tests

- [x] 1.1 Write RED unit & CLI tests first in `tests/checks/analyze/dev-incident.test.mjs` (covering AC1 recorded vs ghost + global home exit 2, AC2 `session.lock` conflict + redacted `gui.log`/`startup-*.log`/`bizsim-host.jsonl` window + `--strict` exit 1 + missing `lsof` `degraded: true`, AC3 read-only zero-write on empty home + token redaction)
- [x] 1.2 Implement `probes/analyze/dev-incident.mjs` reusing `tools/dev/lib/dev-instance.mjs`, and expose `probe:dev-incident` in `package.json`
- [x] 1.3 Update `probes/analyze/README.md`, `probes/README.md`, `docs/engineering/dev-environment.md`, `AGENTS.md`, `tests/checks/README.md`, and run `pnpm test:census` to update `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: ran `pnpm probe:dev-incident` and `pnpm probe:dev-incident -- --json` against the live repo dev home (read-only; observed 2 recent sessions, `Locks (ok): total=2 active=0 conflicts=0`, `Findings: none`)
- [x] 2.2 Falsifier: `tests/checks/analyze/dev-incident.test.mjs` went 3/3 RED before `probes/analyze/dev-incident.mjs` existed, and asserts token/secret redaction (`[REDACTED]`) plus `LSOF_UNAVAILABLE` / `degraded: true` when `lsof` is absent

## Delivery Record

- 外部行为: 在 `probes/analyze/dev-incident.mjs` 新增纯只读 dev 运行现场快照探针（`pnpm probe:dev-incident`），1 秒汇总 `runtime/gui.state`、已登记与幽灵进程、`sessions/**/session.lock` 持锁冲突、最近会话与脱敏后的 `runtime/gui.log` / `startup-*.log` / `bizsim-host.jsonl` 时间窗告警。
- 影响面: `AGENTS.md`, `checks/test/suite-census.json`, `docs/engineering/dev-environment.md`, `package.json`, `probes/README.md`, `probes/analyze/README.md`, `probes/analyze/dev-incident.mjs`, `tests/checks/README.md`, `tests/checks/analyze/dev-incident.test.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: CLI exit / token leakage / false-clean lock report on missing `lsof` / global home isolation bypass
- 选层理由: `tests/checks/analyze/dev-incident.test.mjs` 直接测试 `collectDevIncidentSnapshot` 注入夹具与真实 CLI 子进程（含真实临时持锁进程、敏感日志样本与空 home），是能验证只读零污染、脱敏与真实 `lsof` 锁扫描的最低确定性层；纯静态检查无法验证多文件日志时间窗与子进程退出码。
- 台阶: n/a
- 实际跑了什么: `pnpm test:census` (240 suites)、`node --import ./checks/test/preload.mjs --test tests/checks/analyze/dev-incident.test.mjs tests/contracts/checks-layout.spec.mjs tests/contracts/doc-contract.spec.mjs` (39/39 PASS)、`pnpm test:checks` (70 files, 594/594 PASS)、`pnpm verify:fast` (21/21 PASS)、`pnpm openspec:check` (PASS)、`pnpm probe:dev-incident`、`pnpm probe:dev-incident -- --json`
- 证据坐标: `tests/checks/analyze/dev-incident.test.mjs` (3/3 PASS)、`runtime/reports/verify/2026-12-05T11-34-14-200Z.json`
- 先红检查: 实施前运行 `node --import ./checks/test/preload.mjs --test tests/checks/analyze/dev-incident.test.mjs` 3/3 FAIL (`MODULE_NOT_FOUND` / `ERR_MODULE_NOT_FOUND` on `probes/analyze/dev-incident.mjs`)
- 未执行的检查: `pnpm test` (`spec`/`e2e`/`entry` lanes run next in final verification), `pnpm verify` (`pack-artifact`, `pack-install` skipped by `verify:fast` — no `packages/bizsim-pack/` changes)

## Deviation Register

- none: all scope matches proposal (`skip_specs: true`, Layer-A read-only probe/docs/policy tests only).

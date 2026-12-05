# Tasks

## 1. Read-only dev-incident probe, docs, and tests

- [ ] 1.1 Write RED unit & CLI tests first in `tests/checks/analyze/` (covering AC1 recorded vs ghost + global home exit 2, AC2 `session.lock` conflict + redacted `gui.log`/`startup-*.log`/`bizsim-host.jsonl` window + `--strict` exit 1 + missing `lsof` `degraded: true`, AC3 read-only zero-write on empty home + token redaction)
- [ ] 1.2 Implement read-only snapshot probe in `probes/analyze/` reusing `tools/dev/lib/dev-instance.mjs`, and expose `probe:dev-incident` in `package.json`
- [ ] 1.3 Update `probes/analyze/README.md`, `probes/README.md`, `docs/engineering/dev-environment.md`, `AGENTS.md`, `tests/checks/README.md`, and run `pnpm test:census` to update `checks/test/suite-census.json`

## 2. Sighting

- [ ] 2.1 Real entry: run `pnpm probe:dev-incident` and `pnpm probe:dev-incident -- --json` against the live repo dev home (read-only) and verify clean output & redacted URL/tokens
- [ ] 2.2 Falsifier: verify the new `tests/checks/analyze/` suite fails red if token redaction or `lsof`-missing `degraded: true` reporting is removed

## Delivery Record

- 外部行为: 在 `probes/analyze/` 新增纯只读 dev 运行现场快照探针（`pnpm probe:dev-incident`），1 秒汇总 `runtime/gui.state`、已登记与幽灵进程、`sessions/**/session.lock` 持锁冲突、最近会话与脱敏后的 `runtime/gui.log` / `startup-*.log` / `bizsim-host.jsonl` 时间窗告警。
- 影响面: `package.json`, `probes/analyze/README.md`, `probes/README.md`, `docs/engineering/dev-environment.md`, `AGENTS.md`, `tests/checks/README.md`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: CLI exit / token leakage / false-clean lock report on missing `lsof` / global home isolation bypass
- 选层理由: `tests/checks/analyze/` 直接测试 `collectDevIncidentSnapshot` 注入夹具与真实 CLI 子进程（含真实临时持锁进程、敏感日志样本与空 home），是能验证只读零污染、脱敏与真实 `lsof` 锁扫描的最低确定性层；纯静态检查无法验证多文件日志时间窗与子进程退出码。
- 台阶: n/a
- 实际跑了什么: 未采集（待实施后回填）
- 证据坐标: 未采集（待实施后回填）
- 先红检查: 未采集（待写红测后回填）
- 未执行的检查: `pnpm test`, `pnpm verify` (`pack-artifact`, `pack-install` skipped by `verify:fast` — no `packages/bizsim-pack/` changes)

## Deviation Register

- none: all scope matches proposal (`skip_specs: true`, Layer-A read-only probe/docs/policy tests only).

# Tasks

## 1. Multi-role trajectory diagnostic engine and CLI probe

- [x] 1.1 Add red tests in `tests/lib/evidence/trajectory-diagnose.spec.mjs` covering single-bucket Lead + child discovery (proving unrelated buckets are never read), pure-Node `/export` ZIP diagnosis, per-role/total ledger, BizSim smell detectors (protected artifact write, `bash sleep`, `node_modules/` fishing, `/tmp/` write, subagent tool-contract mismatch, `FS_NOT_OBSERVED` rewrite, `logs/checks.md` gate thrashing), raw-log vs frozen-summary vs Cockpit projection consistency checks, and time-window `bizsim-host.jsonl` correlation (plus graceful absence)
- [x] 1.2 Implement `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs` and the read-only `show` probe `probes/analyze/trajectory.mjs` (plus `probe:trajectory` script in `package.json`)
- [x] 1.3 Update `docs/engineering/dev-environment.md`, `probes/README.md`, `probes/analyze/README.md`, `packages/bizsim-pack/src/README.md`, `tests/lib/README.md`, and `checks/test/suite-census.json` (plus `docs/reference/run-protocol-map.md` and `docs/reference/spec-trace.md` at archive closeout)

## 2. Sighting

- [x] 2.1 Real entry: ran `DSH_HOME="$PWD/runtime/harness-home" node probes/analyze/trajectory.mjs --run <Documents>/deepseek-harness/default-workspace/runs/case-overseas-expansion` — reconstructed all 10 sessions (Lead + 9 children, 391 steps, 465 tool calls), detected `protected-artifact-write` (`python3` bypass), `bash-sleep-polling` (21 calls / ~295s), `source-tree-fishing`, `tool-contract-mismatch`, `gate-thrashing` (`check:pev`), and `frozen-summary-stale`; aligned `file_path` / `fs_write` / bash-bypass matching in `trace-log.mjs` and `trajectory-diagnose.mjs`
- [x] 2.2 Falsifier: temporarily disabled `detectToolContractMismatches` in `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`; both `diagnoseRun` and `diagnoseExportZip` in `tests/lib/evidence/trajectory-diagnose.spec.mjs` went red (`smellKinds.has('tool-contract-mismatch')`); restored and re-verified green

## Delivery Record

- 外部行为: 新增跨多代理树只读诊断引擎 `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs` 与 `probes/analyze/trajectory.mjs`（`pnpm probe:trajectory`，支持 `--run` 单 bucket 寻址与 DSH 原生 `/export` `--zip`），并在 `docs/engineering/dev-environment.md` / `probes/README.md` / `probes/analyze/README.md` 补齐场景化“DSH 原生 + BizSim 探针”排障利用手册；同步按真实轨迹实测结果将 `file_path`/`fs_write`/bash 旁路匹配补齐到 `packages/bizsim-pack/src/host/trace-log.mjs`。
- 影响面: `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`, `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/host/trace-log.mjs`, `packages/bizsim-pack/src/host/receipts.mjs`, `packages/bizsim-pack/src/host/session-link.mjs`, `packages/bizsim-pack/src/host/default-workspace.mjs`, `packages/bizsim-pack/src/host/credentials.mjs`, `packages/bizsim-pack/src/README.md`, `probes/analyze/trajectory.mjs`, `probes/analyze/README.md`, `probes/README.md`, `docs/engineering/dev-environment.md`, `package.json`, `tests/lib/evidence/trajectory-diagnose.spec.mjs`, `tests/lib/host/host-trace-log.spec.mjs`, `tests/lib/README.md`, `checks/test/suite-census.json`
- 验收面: L0, L2, L3
- 证据等级: deterministic test, controlled observation
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/lib/host/*.spec.mjs tests/lib/evidence/*.spec.mjs` (129/129 PASS), 真实案例实测 `node probes/analyze/trajectory.mjs --run .../case-overseas-expansion` (10 sessions / 71 smells / 1 consistency mismatch), `pnpm export-dist`, `pnpm test:mutants -- --record-baseline`, `pnpm test` (全量), `pnpm verify` (含 `pack-artifact` 与 `pack-install`)
- 证据坐标: `tests/lib/evidence/trajectory-diagnose.spec.mjs` (3/3 PASS); `tests/lib/host/host-trace-log.spec.mjs` (5/5 PASS); `probes/analyze/trajectory.mjs` 实测 `case-overseas-expansion` 输出; `pnpm verify` + `pnpm test` 绿灯
- 先红检查: 实现前运行 `tests/lib/evidence/trajectory-diagnose.spec.mjs` 报 `ERR_MODULE_NOT_FOUND` (RED)；反例检查注释 `detectToolContractMismatches` 使两项测试同时失败 (RED)，恢复后全绿 (GREEN)
- 未执行的检查: L4 真实人工走查（属发版验收，不在单次研发变更门禁内）

## Deviation Register

- 独立代码审查（`subagent:1e670898-d956-4b5e-a08b-7f2c08c5f542`）指出 4 项改进（`listChildSubagents` 缩窄为单 bucket 寻址、ZIP `maxOutputLength` 与边界/ZIP64 校验、`exporter.export` 异常兜底与引号密钥脱敏、以及 `receipts.mjs`/`session-link.mjs`/`default-workspace.mjs`/`credentials.mjs` 统一走 `bizsim:host` 留痕），已在变更 2 落地前全部修复并补齐回归单测。

# Tasks

## 1. Host native trace logging and runtime smell observer

- [x] 1.1 Add red unit tests in `tests/lib/host/host-trace-log.spec.mjs` covering `redactLogValue`, `installHostLogExporter` (rotation, redaction, `bizsim:*` + host `warn`/`error` filtering, fail-soft write failure, no `~/.dsh` leak when unset), `detectRuntimeToolSmells`, `installRuntimeToolObserver` (`tools/result`), and end-to-end wiring via `apply(ctx)` (egress deny, headless HITL, Cockpit 4xx)
- [x] 1.2 Implement `packages/bizsim-pack/src/host/trace-log.mjs` and wire `installHostLogExporter`, `installRuntimeToolObserver`, egress/HITL trace emission, and Cockpit 4xx/5xx route error observation in `packages/bizsim-pack/src/index.js` and `packages/bizsim-pack/src/cockpit/routes.mjs`
- [x] 1.3 Update `packages/bizsim-pack/src/README.md`, `docs/architecture/data-and-storage.md`, `docs/architecture/traces-and-feedback.md`, and `tests/lib/README.md` (with `docs/reference/spec-trace.md` updated at archive closeout)

## 2. Sighting

- [x] 2.1 Real entry: verify `apply(ctx)` with a Cordis-shaped `ctx.logger` + `tools/result` + `tools/pre-execute` + Cockpit route refusal writes redacted JSONL rows into an isolated `$DSH_HOME/logs/bizsim-host.jsonl` and leaves Session events untouched
- [x] 2.2 Falsifier: temporarily disable `installRuntimeToolObserver` wiring in `packages/bizsim-pack/src/index.js`; confirm `tests/lib/host/host-trace-log.spec.mjs` goes red (`tools/result listener must be registered`); restore and re-run `pnpm verify:fast && pnpm test:spec`

## Delivery Record

- 外部行为: 宿主层通过 Cordis `ctx.logger('bizsim:...')` 发射 egress 拦截、headless HITL、Cockpit 4xx/5xx 与 `tools/result` 运行期反模式观测记录，并经由可注销 `ctx.logger.exporter()` 脱敏滚动写入隔离 `$DSH_HOME/logs/bizsim-host.jsonl`（单份 `.1.jsonl` 备份），零自定义 Session 事件、零阻断、写入失败静默降级。
- 影响面: `packages/bizsim-pack/src/host/trace-log.mjs`, `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/README.md`, `docs/architecture/data-and-storage.md`, `docs/architecture/traces-and-feedback.md`, `tests/lib/host/host-trace-log.spec.mjs`, `tests/lib/README.md`, `checks/test/suite-census.json`
- 验收面: L0, L3
- 证据等级: deterministic test
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/lib/host/*.spec.mjs` (67/67 PASS), `pnpm test:spec`, `pnpm verify:fast` (19/19 gates PASS), `pnpm test:census`
- 证据坐标: `tests/lib/host/host-trace-log.spec.mjs` (5/5 PASS: redaction, rotation, fail-soft, smell detection, `apply(ctx)` end-to-end JSONL output with 0 `session.append` calls)
- 先红检查: 实现前运行 `node --test tests/lib/host/host-trace-log.spec.mjs` 报错 `ERR_MODULE_NOT_FOUND` (RED)；反例检查临时注释 `packages/bizsim-pack/src/index.js` 的 `installRuntimeToolObserver` 报 `AssertionError: tools/result listener must be registered` (RED)，恢复后全绿 (GREEN)
- 未执行的检查: `pack-artifact`, `pack-install`, `pnpm test:e2e`, `pnpm test:mutants`（将在变更 2 完成后统一运行完整 `pnpm verify && pnpm test`）

## Deviation Register

- none: 严格遵循 DSH `practices.md`（不写自定义 Session 事件、使用 `tools/result` 弱钩子），无偏离。

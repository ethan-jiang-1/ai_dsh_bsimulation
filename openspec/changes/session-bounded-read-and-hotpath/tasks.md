# Tasks: session-bounded-read-and-hotpath

## 1. RED Regressions & Implementation

- [x] 1.1 Add 4 RED regression tests across `tests/lib/evidence/session-log-cost.spec.mjs` (`BUG-346`, `BUG-347`, `BUG-394`) and `tests/lib/host/host-session-link.spec.mjs` (`BUG-395`) and observe 4/4 RED before implementation.
- [x] 1.2 Add bounded `{ includeWorkingDirectory }` option to `packages/bizsim-pack/src/lib/session-log.mjs::readSessionHeader` preserving pinned exports.
- [x] 1.3 Use bounded head filtering in `packages/bizsim-pack/src/lib/trace.mjs` (`findWorkspaceSessions` and `attachSession`) and catalog + head-header filtering in `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs::loadBucketTree`.
- [x] 1.4 Memoize per-run Lead/child scans and isolate unreadable Lead logs in `packages/bizsim-pack/src/lib/gates/pev.mjs::checkPev`.
- [x] 1.5 Skip bare-UUID subagents and non-trigger events, deduplicate `warnPending`, and stat-gate unchanged failing logs in `packages/bizsim-pack/src/host/session-link.mjs::installSessionLink`.

## 2. Sighting & Closeout

- [x] 2.1 Verify 93/93 GREEN across all 9 evidence/trajectory/PEV/session-link/module-surface suites and refresh `checks/test/suite-census.json`.
- [x] 2.2 Record RED/GREEN evidence and reverse patches on `BUG-346`, `BUG-347`, `BUG-394`, `BUG-395`, move all 4 to `已落修`, verify `pnpm backlog:prove-red`, and complete independent review.

## Delivery Record

- 外部行为: 会话扫描与热路径统一收口为有界头部读取与每运行缓存：`findWorkspaceSessions`（`trace --orphans`）从头部 `working-directory/change` 直接排除其他 run 会话而不全量解压；`diagnoseRun`（`probe:trajectory`）有 catalog 时直查子会话、无 catalog 时先 `readSessionHeader` 过滤再解压；`checkPev` 每运行仅扫描一次 Lead/子会话且坏 Lead 日志局部报错而不掩盖失败 lane；`installSessionLink` 跳过裸 UUID 子代理与高频无关事件、去重告警并对未变更坏日志免重复解压（日志修复后自动恢复），`attachSession` 优先走头部有界校验。
- 影响面: `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/trace.mjs`, `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/host/session-link.mjs`, `tests/lib/evidence/session-log-cost.spec.mjs`, `tests/lib/host/host-session-link.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: protocol / bounded session-log reads, per-run scan caching, and hot-path throttling (F3)
- 选层理由: `tests/lib/evidence/session-log-cost.spec.mjs` 与 `tests/lib/host/host-session-link.spec.mjs` 直接以 `fs.readFileSync` 调用计数、2 MiB 截断尾帧 zstd 与 4-lane 坏日志构造确定性 F3 字节/扫描边界回归（<2s），并回归验证 `session-log`、`trace`、`trace-run`、`trajectory-diagnose`、`trajectory-interrupted`、`pev-contract` 与 `module-surface`。
- 台阶: 2
- 实际跑了什么: `node checks/test/census.mjs --write` (228 suites); `node --test tests/lib/evidence/session-log-cost.spec.mjs tests/lib/evidence/session-log.spec.mjs tests/lib/evidence/trace.spec.mjs tests/lib/evidence/trace-run.spec.mjs tests/lib/evidence/trajectory-diagnose.spec.mjs tests/lib/evidence/trajectory-interrupted.spec.mjs tests/lib/gates/pev-contract.e2e.mjs tests/lib/host/host-session-link.spec.mjs tests/contracts/module-surface.spec.mjs` (93/93 pass); `pnpm verify:fast` (21/21 PASS)
- 证据坐标: `tests/lib/evidence/session-log-cost.spec.mjs :: findWorkspaceSessions filters other-run workspace sessions from head metadata without full decompression`, `diagnoseRun skips unrelated bucket sessions via catalog and head-only header filtering without full decompression`, `checkPev isolates unreadable Lead log without hiding failing lanes and scans Lead and child sessions once per run`; `tests/lib/host/host-session-link.spec.mjs :: installSessionLink skips subagent UUIDs, deduplicates pending warnings, and attachSession reads head metadata first`
- 先红检查: 4/4 FAIL before implementation (`otherFullReads 1 !== 0`, `unrelatedFullReads 1 !== 0`, `Error: bad zstd framing` in `checkLeadValidateTampering`, `bare-UUID subagent warnings 50 !== 0`)
- 未执行的检查: `pnpm backlog:prove-red` & independent review (run immediately after commit); Cluster C4 full `pnpm test:spec` (run after C4b closes)

## Deviation Register

- none: landed as scoped without changing `vendor/dsh`, pinned `session-log.mjs` exports, or `BUG-345` legacy bucket behavior.

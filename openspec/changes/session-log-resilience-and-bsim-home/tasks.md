# Tasks: session-log-resilience-and-bsim-home

## 1. RED Regressions & Implementation

- [x] 1.1 Add 4 RED regression tests in `tests/lib/evidence/session-log.spec.mjs` covering `BUG-392`, `BUG-393`, `BUG-396`, and `BUG-356`, and observe 4/4 RED before implementation.
- [x] 1.2 Unify `configuredHome()` (`BSIM_HOME || DSH_HOME`, trimmed) across `sessionsRoot`, `describeSessionLookup`, `configuredSessionsRoot` in `packages/bizsim-pack/src/lib/session-log.mjs` and `checkValidatorEvidence` in `packages/bizsim-pack/src/lib/gates/pev.mjs`.
- [x] 1.3 Add `isProbeFsError` fault isolation, `isDirectory()`/`isFile()` anti-shadow checks, and log-bearing dir priority to `findSessionDir`, `resolveSessionLog`, `unsupportedIn`, and `realChildDirs` in `packages/bizsim-pack/src/lib/session-log.mjs`.
- [x] 1.4 Add `StringDecoder('utf8')`, cross-frame line carry, and EOF carry flush to `forEachSessionEvent` (zstd), `forEachSessionHeadEvent`, and `readSessionHeader` in `packages/bizsim-pack/src/lib/session-log.mjs`.
- [x] 1.5 Isolate per-group `G18`/`EACCES`/fs probe errors in `packages/bizsim-pack/src/lib/trace.mjs::findWorkspaceSessions`.

## 2. Sighting & Closeout

- [x] 2.1 Verify 98/98 GREEN across all 8 evidence/publish/PEV suites and refresh `checks/test/suite-census.json`.
- [x] 2.2 Record RED/GREEN evidence and reverse patches on `BUG-392`, `BUG-393`, `BUG-396`, `BUG-356`, move all 4 to `已落修`, verify `pnpm backlog:prove-red`, and complete independent review.

## Delivery Record

- 外部行为: 会话查找与日志解析层统一收口：`$DSH_HOME/sessions` 不可读或为普通文件时，`detail=process`、`traceRun`（回退冻结摘要）、`publishRun`（记录 `publish | FAIL` 审计）与 `checkTrace` 均不再崩溃；`BSIM_HOME` 在未设 `DSH_HOME` 时于查找、attach、trace、orphans 与 PEV 门禁保持单一真相且空白 `DSH_HOME` 按未设处理；无尾换行日志、跨 zstd 帧 header/多字节 UTF-8、同名目录与靠前空目录遮挡全部正确解析；`findWorkspaceSessions` 跳过坏 group 并保留健康会话。
- 影响面: `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/trace.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `tests/lib/evidence/session-log.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: protocol / session-log lookup, streaming UTF-8/zstd parse, BSIM_HOME & group fault isolation (F3)
- 选层理由: `tests/lib/evidence/session-log.spec.mjs` 直接在库与门禁边界构造真实 zstd 跨帧、无尾换行、`chmod 000`/普通文件/环链接及 `BSIM_HOME`-only 环境（<1s），并回归验证 `session-log-cost`、`trace`、`trace-run`、`session-adapter`、`publish`、`pev-contract` 与 `session-trace`。
- 台阶: 2
- 实际跑了什么: `node checks/test/census.mjs --write` (228 suites); `node --test tests/contracts/module-surface.spec.mjs tests/lib/evidence/session-log.spec.mjs tests/lib/evidence/session-log-cost.spec.mjs tests/lib/evidence/trace.spec.mjs tests/lib/evidence/trace-run.spec.mjs tests/lib/evidence/session-adapter.e2e.mjs tests/lib/delivery/publish.spec.mjs tests/lib/gates/pev-contract.e2e.mjs tests/contracts/session-trace.spec.mjs` (105/105 pass); `pnpm backlog:prove-red` (`BUG-392`, `BUG-393`, `BUG-396`, `BUG-356` 4/4 RED→GREEN PASS); `pnpm verify:fast` (21/21 PASS)
- 证据坐标: `tests/lib/evidence/session-log.spec.mjs :: unreadable or non-directory sessions root degrades cleanly across process detail, trace, publish, and trace gate`, `BSIM_HOME without DSH_HOME is honored consistently across lookup, trace, orphans, attach, and pev gate`, `session-log handles missing trailing newline, cross-frame zstd header and UTF-8, directory shadow, and empty-group shadow`, `findWorkspaceSessions skips looping symlink and unreadable session groups without losing healthy sessions`
- 先红检查: 4/4 FAIL before implementation (`Error: ENOTDIR` in `findSessionDir`, `Error: DSH_HOME is required` in `sessionsRoot`, `1 !== 2` on trailing-newline-free child logs, `GrammarError [G18]: symlink cycle` in `findWorkspaceSessions`), verified via `pnpm backlog:prove-red`
- 未执行的检查: Cluster C4 full `pnpm test:spec` (run after C4b closes)

## Deviation Register

- none: landed as scoped without changing `vendor/dsh`, pinned `session-log.mjs` exports, or legacy no-catalog bucket behavior (`BUG-345`).

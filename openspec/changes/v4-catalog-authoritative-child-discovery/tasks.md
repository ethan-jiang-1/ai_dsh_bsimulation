# Tasks: v4-catalog-authoritative-child-discovery

## 1. Spec Delta, RED Regression & Single-Owner Fix

- [x] 1.1 Author `specs/run/evidence/spec.md` refining `Child-session discovery is bounded by the parent session` so DSH v4 parent logs are catalog-authoritative and the workspace-bucket fallback applies only to pre-catalog legacy v3 logs.
- [x] 1.2 Add permanent RED regression test in `tests/lib/evidence/session-log-cost.spec.mjs` verifying 0 sibling log opens for a childless v4 parent in a 40+ sibling workspace bucket while legacy v3 retains bucket discovery; observe genuine RED failure before production edits.
- [x] 1.3 Update `packages/bizsim-pack/src/lib/session-log.mjs` (`sessionLogGeneration`, `readParentCatalog`, `childSessionCandidates`) to treat DSH v4 logs as catalog-authoritative and delegate `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs::loadBucketTree` to `childSessionCandidates`.
- [x] 1.4 Align pre-catalog synthetic v4 test fixtures in `tests/cli/surface.e2e.mjs`, `tests/lib/evidence/trace.spec.mjs`, `tests/lib/gates/pev-contract.e2e.mjs`, and `tests/lib/evidence/session-log-cost.spec.mjs` with DSH v4 `subagent/catalog` (and v3 for the legacy `no-catalog` head-filter mode).

## 2. Verification, Proof & Closeout

- [x] 2.1 Refresh `checks/test/suite-census.json`, verify `pnpm test:spec`, `pnpm verify:fast`, and `pnpm backlog:prove-red BUG-345-trace-child-discovery-scans-workspace-bucket` RED→GREEN PASS.
- [x] 2.2 Complete independent read-only review and archive change + `BUG-345`.

## Delivery Record

- 外部行为: DSH v4 父日志（`session.v4.jsonl` / `session.v4.jsonl.zstd`）在 `childSessionCandidates`、`listChildSubagents`、`traceFacts`、`checkTrace`、`checkPev` 与 `diagnoseRun` 中严格以 `subagent/catalog` 为唯一权威候选源（0 条 catalog 即返回空集，打开 0 个同桶无关会话，保持 O(1)）；历史 pre-catalog 的 DSH v3 父日志无 catalog 时仍保留单桶回退发现能力。
- 影响面: `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`, `tests/lib/evidence/session-log-cost.spec.mjs`, `tests/lib/evidence/trace.spec.mjs`, `tests/lib/gates/pev-contract.e2e.mjs`, `tests/cli/surface.e2e.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: unbounded-workspace-bucket-scan-on-v4-parent (F3)
- 选层理由: 在 `session-log-cost.spec.mjs` 中直接插桩 `fs.openSync`/`fs.readFileSync` 对真实 40+ 同桶会话验证 v4 零额外打开与 v3 兼容发现，并在全量 evidence/pev/surface 与 `pnpm test:spec` 下校验零回归。
- 台阶: 2
- 实际跑了什么: `node --test tests/lib/evidence/*.spec.mjs tests/lib/gates/pev-contract.e2e.mjs tests/cli/surface.e2e.mjs tests/contracts/cockpit-documents.spec.mjs` (134/134 pass); `pnpm test:spec` (pass); `pnpm test:census`; `pnpm verify:fast` (21/21 pass); `pnpm backlog:prove-red BUG-345-trace-child-discovery-scans-workspace-bucket` (RED -> GREEN)
- 证据坐标: `tests/lib/evidence/session-log-cost.spec.mjs :: v4 parent with no subagent/catalog does not scan workspace bucket while legacy v3 retains bucket fallback`
- 先红检查: FAIL before implementation (`childSessionCandidates` returned 43 workspace-bucket siblings for a childless v4 parent instead of `[]`)
- 未执行的检查: Full `pnpm test` (run right after archiving BUG-345)

## Deviation Register

- none: landed as scoped with `vendor/dsh` untouched and `session-log.mjs` export surface unchanged.

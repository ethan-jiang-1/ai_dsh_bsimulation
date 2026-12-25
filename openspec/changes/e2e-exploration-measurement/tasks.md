# Tasks

## 1. Escape-rate by-source

- [x] 1.1 `EscapeBucketCounts.bySource` + `emptyEscapeBucket` + `mergeEscapeBuckets` + `readBucket` + optional `validateBucket`
- [x] 1.2 `parseBugRecord.source` → `addBugRecordToBucket` → summary `sources` + text line
- [x] 1.3 escape-rate tests updated (deepEqual GC ledger gains `bySource`)

## 2. Journey fixture freshness

- [x] 2.1 `probes/e2e/fixture-freshness.ts` (`staleFixtureRuns`, `fixtureFreshnessError`)
- [x] 2.2 `journey.ts` calls it before running journeys (mismatch → exit 2, rebuild hint)
- [x] 2.3 `tests/checks/e2e/fixture-freshness.test.ts` (fresh / mismatch / accepted+legacy)

## 3. Strict-context rule

- [x] 3.1 `docs/engineering/testing.md` paragraph
- [x] 3.2 `client-strict-context-matrix.spec.ts` row for `installReadOnlyViewerComposerLock`

## Delivery Record

- 外部行为: escape-rate 显示 sources；旧 pack fixture 在 journey 前 exit 2；testing.md 写 strict-context 规则。
- 影响面: `tools/backlog/archive-ledger.ts`, `probes/analyze/escape-rate.ts`, `probes/e2e/fixture-freshness.ts`, `probes/e2e/journey.ts`, `docs/engineering/testing.md`, `tests/contracts/client-strict-context-matrix.spec.ts`, `tests/checks/analyze/escape-rate.test.ts`, `tests/checks/e2e/fixture-freshness.test.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: analyzer aggregation / fixture identity guard / client context contract doc
- 选层理由: 都是 tooling/docs；checks 与 spec lane 的纯函数测试已能看见；无浏览器面。
- 台阶: n/a
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/checks/analyze/escape-rate.test.ts tests/checks/e2e/fixture-freshness.test.ts tests/contracts/client-strict-context-matrix.spec.ts`（全部通过）；`pnpm probe:escape-rate --json`（sources 有 e2e:2）；`pnpm verify:fast`
- 证据坐标: `tests/checks/analyze/escape-rate.test.ts`, `tests/checks/e2e/fixture-freshness.test.ts`, `tests/contracts/client-strict-context-matrix.spec.ts`
- 先红检查: 未做 red-first（tooling 新守卫）；`fixture-freshness.test.ts` 的 mismatch 负例与 `escape-rate.test.ts` 的旧桶兼容用例覆盖了守卫的拒绝路径。
- 未执行的检查: `test:spec`, `test:e2e`, `test:checks`, `test:entry`, `test:client:whole`, `test:page`, `test:coverage`, `test:mutants`
- 删除项: escape-rate 的「不读 source」盲点被删；journey 对旧 pack fixture 的假红入口被删。
- 归属文件: `tools/backlog/archive-ledger.ts`, `probes/analyze/escape-rate.ts`, `probes/e2e/fixture-freshness.ts`, `probes/e2e/journey.ts`, `docs/engineering/testing.md`, `tests/contracts/client-strict-context-matrix.spec.ts`, `tests/checks/analyze/escape-rate.test.ts`, `tests/checks/e2e/fixture-freshness.test.ts`

## Deviation Register

- none: no deviation.

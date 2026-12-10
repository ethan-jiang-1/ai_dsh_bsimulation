# Tasks

## 1. Drop legacy v3 session-log support and bucket-scan fallback

- [x] 1.1 Narrow `SUPPORTED_GENERATIONS` to `['v4']`, delete `realChildDirs` and `sessionLogGeneration`, and make `readParentCatalog`/`childSessionCandidates` unconditionally catalog-only in `packages/bizsim-pack/src/lib/session-log.ts`.
- [x] 1.2 Source `SUPPORTED_GENERATIONS` in `packages/bizsim-pack/src/lib/publish.ts` and remove `hasCatalog` + legacy fallback loop from `packages/bizsim-pack/src/lib/trajectory-diagnose.ts` (and update comment in `packages/bizsim-pack/src/lib/trace.ts`).
- [x] 1.3 Write `specs/run/evidence/spec.md` delta, tighten `openspec/rejected/run.md` (`R-022`), and update evidence/defensive tests (`session-log-cost.spec.ts`, `session-log.spec.ts`, `trajectory-diagnose.spec.ts`, `session-adapter.e2e.ts`, `defensive-coverage.spec.ts`).

## 2. Sighting

- [x] 2.1 Real entry: ran `bsim check --gate trace` via `tests/lib/evidence/session-adapter.e2e.ts` and evidence `.spec.ts` suites verifying `session.v3.jsonl` fails closed with `unsupported log generation (v3); this pack supports v4` and childless/corrupt/v3 parents open 0 sibling logs.
- [x] 2.2 Falsifier: verified before tightening `session-log-cost.spec.ts:262` that the old `mode=no-catalog` v3 fallback expectation went RED (`mode=no-catalog: real child session must still be diagnosed`) once v3 bucket fallback was removed; restoring v4-only assertions returned 121/121 targeted tests and 1393/1393 `pnpm test:spec` GREEN.

## Delivery Record

- 外部行为: DSH session-log adapter supports `v4` only (`session.v3.jsonl[.zstd]` fails closed as unsupported generation `v3` naming `v4`), and child-session discovery is unconditionally `subagent/catalog`-only with zero workspace-bucket scanning.
- 影响面: `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/publish.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `openspec/rejected/run.md`, `tests/lib/evidence/session-log-cost.spec.ts`, `tests/lib/evidence/session-log.spec.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`, `tests/lib/evidence/session-adapter.e2e.ts`, `tests/contracts/defensive-coverage.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: loader / CLI exit / rule drift
- 选层理由: `tests/lib/evidence/*.spec.ts` exercises the real in-process session-log adapter and `diagnoseRun` with `fs.openSync` instrumentation, and `tests/lib/evidence/session-adapter.e2e.ts` exercises the real `bsim check --gate trace` CLI boundary; cheaper static checks cannot verify runtime generation rejection or sibling-open counts.
- 台阶: 2
- 实际跑了什么: `pnpm vitest run tests/lib/evidence/ tests/contracts/{defensive-coverage,module-surface}.spec.ts tests/lib/delivery/publish.spec.ts tests/lib/gates/pev-contract.e2e.ts tests/cli/surface.e2e.ts`; `pnpm test:spec`; `pnpm typecheck`; `pnpm lint`; `pnpm verify:fast`
- 证据坐标: `tests/lib/evidence/session-log-cost.spec.ts` :: `v4 parent with no subagent/catalog does not scan workspace bucket and legacy v3 is unsupported`; `tests/lib/evidence/session-adapter.e2e.ts` :: `an unknown or retired generation is reported as unsupported while DSH-migrated v3+v4 resolves v4`; `tests/contracts/defensive-coverage.spec.ts` :: `env, doctor, case-create, present-receipt, publish, run-settings, session-log, and write guard filesystem boundaries`
- 先红检查: dropping v3 fallback turned legacy `session-log-cost.spec.ts` `mode=no-catalog` RED before test alignment; updated v4-only assertions pass 121/121 and `pnpm test:spec` 1393/1393 GREEN
- 未执行的检查: `pack-artifact`, `pack-install`, `pnpm test:mutants` (deferred to post-archive settlement on clean tree)

## Deviation Register

- requirement-name: OpenSpec rejects a `MODIFIED` block that drops a scenario and rejects `REMOVED`+`ADDED` of the same name; replaced `Child-session discovery is bounded by the parent session` (`REMOVED`) with `Child-session discovery is strictly bound to the parent v4 catalog` (`ADDED`) and updated `docs/reference/spec-trace.md` in the archive commit. Basis: `openspec validate --strict`; Landing: `openspec/specs/run/evidence/spec.md` + `docs/reference/spec-trace.md`.

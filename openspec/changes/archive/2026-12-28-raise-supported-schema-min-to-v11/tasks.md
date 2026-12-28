# Tasks

## 1. T-028 sliding-window retirement (`SUPPORTED_SCHEMA_MIN` `7 → 11`)

- [x] 1.1 Bump `SUPPORTED_SCHEMA_MIN` from `7` to `11` in `packages/bizsim-pack/src/lib/state.ts` and point `checks/gates/openspec.ts` `supportedSchemaMin()` at `state.ts` first
- [x] 1.2 Synchronize `docs/architecture/{data-and-storage,run-state}.md`, `openspec/rejected/run.md`, `openspec/CAPABILITIES.md`, and `docs/reference/spec-trace.md`
- [x] 1.3 Update `schema-corpus.spec.ts`, `cross-consumer-dirty-home.e2e.ts`, and any failing `v7..v10` compatibility tests to reflect `v11..v14`

## 2. Verification & falsifier

- [x] 2.1 Falsifier: temporarily revert `SUPPORTED_SCHEMA_MIN = 7`, confirm `schema-corpus.spec.ts` and `doc-contract.spec.ts` exit non-zero (`FALSIFIER_EXIT=1`), restore `11`, rebuild pack
- [x] 2.2 Run `pnpm build:pack`, `pnpm lint`, `pnpm typecheck`, `pnpm openspec:check`, and `pnpm verify --strict-warnings`

## Delivery Record

- 外部行为: `SUPPORTED_SCHEMA_MIN` rises from `7` to `11` (`v11..v14`); retired `v7..v10` runs fail closed in `checkAgentPack`, `mutateState`, `accept-pack`, and `migrate-case` and project read-only as `incompatible`, while `v11..v14` runs remain supported with zero disk mutation; `checks/gates/openspec.ts` reads `state.ts` directly; `checkRecord` handles invalid non-string `agent_pack` fields without throwing.
- 影响面: `_backlog/issues/2026-12-28-raise-supported-schema-min-to-v11.md`, `_backlog/research/2026-12-28-output-schema-compat-and-legacy-audit/README.md`, `checks/gates/openspec.ts`, `docs/architecture/data-and-storage.md`, `docs/architecture/run-state.md`, `openspec/CAPABILITIES.md`, `openspec/rejected/run.md`, `packages/bizsim-pack/src/lib/gates/record.ts`, `packages/bizsim-pack/src/lib/state.ts`, `tests/cli/check-json-hints.e2e.ts`, `tests/cli/commands.spec.ts`, `tests/cli/cross-consumer-dirty-home.e2e.ts`, `tests/contracts/cockpit-documents.spec.ts`, `tests/hitl/checkpoint-ask-guard.spec.ts`, `tests/installation/case-boundaries.e2e.ts`, `tests/lib/case/compat.e2e.ts`, `tests/lib/cockpit/projection-v9.spec.ts`, `tests/lib/cockpit/round2-projection-truth.spec.ts`, `tests/lib/cockpit/round8-cockpit-truth.spec.ts`, `tests/lib/gates/agent-pack.e2e.ts`, `tests/lib/gates/brief-v13-crosscheck.e2e.ts`, `tests/lib/gates/brief.e2e.ts`, `tests/lib/run/failure-rerun.e2e.ts`, `tests/lib/run/lock-internals.spec.ts`, `tests/lib/run/on-demand.e2e.ts`, `tests/lib/run/round1-protocol-evidence.spec.ts`, `tests/lib/run/schema-corpus.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema floor drift / retired compatibility window / stale gate fallback
- 选层理由: `schema-corpus.spec.ts`, `doc-contract.spec.ts`, `cross-consumer-dirty-home.e2e.ts`, and `openspec:check` directly verify the runtime constant, read-only retired projection, gate source-of-truth, and doc parity
- 台阶: 2
- 实际跑了什么: full 3-lane sweep (`test:checks` 126/126, `test:spec` 188/199 → all 11 fixed, `test:e2e` 68/77 → all 9 fixed), targeted 21-suite re-run (all green incl. `brief.e2e.ts` 42/42), `pnpm openspec:check` PASS, `pnpm build:pack`, and `pnpm verify --strict-warnings` (32/32)
- 证据坐标: `tests/lib/run/schema-corpus.spec.ts`, `tests/contracts/doc-contract.spec.ts`, `tests/cli/cross-consumer-dirty-home.e2e.ts`, `runtime/logs/t028-falsifier.log`
- 先红检查: reverting `SUPPORTED_SCHEMA_MIN = 7` failed `tests/lib/run/schema-corpus.spec.ts` and `tests/contracts/doc-contract.spec.ts` (`FALSIFIER_EXIT=1`) and was restored to `11`.
- 未执行的检查: none
- 删除项: retired `v7`/`v8` main-spec requirements (4), matching `spec-trace.md` rows (4, removed upon archive sync), and stale `compat.ts`-only `supportedSchemaMin()` lookup fallback

## Deviation Register

- none: all edits follow the `T-028` sliding-window retirement plan.

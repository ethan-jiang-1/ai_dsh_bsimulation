# Tasks

## 1. Controlled Rebaseline (9-Step Checklist from `openspec/CAPABILITIES.md`)

- [x] 1.1 Map every old capability path and requirement (`KEEP`/`FOLD`/`MOVE`, `17 → 20` capabilities, `179 → 164` requirements) with zero active changes in `openspec/changes/`.
- [x] 1.2 Rebuild `openspec/specs/` cleanly (new `platform/host-runtime`, `cockpit/workspace-ui`, `cockpit/live-ui`, `cockpit/decision-ui`; delete `openspec/specs/cockpit/ui/`; consolidate `host-boundary`, `projection`, `protocol`, `lifecycle`, `orchestration`; relocate 4 misplaced requirements).
- [x] 1.3 Sync `openspec/CAPABILITIES.md` (catalog + 3 anti-rot rules), `docs/reference/spec-trace.md` (1:1 exact titles), `CHARTER.md`, `docs/architecture/{cockpit,overview}.md`, `openspec/rejected/{cockpit,platform}.md`, `openspec/changes/archive/STATUS.md`, and 6 affected `待落地` issue cards.
- [x] 1.4 Verify `openspec list --specs --json`, `openspec validate --specs --strict`, `pnpm openspec:check`, `pnpm verify --strict-warnings`, `pnpm test:spec`, `pnpm test:checks`, `pnpm test:e2e`, and zero `packages/bizsim-pack/` / `vendor/dsh/` diffs.

## 2. Independent Audit & Human Review

- [x] 2.1 Run independent read-only `research` subagent lossless-mapping audit (`VERDICT: APPROVED`).
- [x] 2.2 Stop before archive and await explicit human `review: user` sign-off (`class: protected`).

## Delivery Record

- 外部行为: Rebaselined `openspec/specs/` from 17 capabilities (179 requirements) to 20 nested capabilities (164 requirements, every capability `<= 13/25`, every requirement body `<= 500` chars) across the 5 existing domains with zero runtime code changes; relocated 4 misplaced requirements, removed `openspec/specs/cockpit/ui/`, added 3 anti-rot authoring rules in `openspec/CAPABILITIES.md`, and synced `docs/reference/spec-trace.md`, `CHARTER.md`, architecture/rejected docs, `STATUS.md`, and 6 `待落地` backlog cards.
- 影响面: `CHARTER.md`, `_backlog/issues/2026-12-26-01-ingest-coverage-and-readability-receipt.md`, `_backlog/issues/2026-12-26-03-human-receipts-and-review-audit-v14.md`, `_backlog/issues/2026-12-26-04-runtime-resilience-posture-and-rerun-diff.md`, `_backlog/issues/2026-12-26-05-dual-sandbox-routing-and-studio-upgrade.md`, `_backlog/issues/2026-12-26-06-cockpit-trust-proof-and-clean-export.md`, `_backlog/issues/2026-12-26-07-reconnect-resilience-and-trajectory-eval.md`, `_backlog/issues/2026-12-26-openspec-specs-20cap-rebaseline.md`, `docs/architecture/cockpit.md`, `docs/architecture/overview.md`, `docs/reference/spec-trace.md`, `openspec/CAPABILITIES.md`, `openspec/changes/archive/STATUS.md`, `openspec/rejected/cockpit.md`, `openspec/rejected/platform.md`, `openspec/specs/agent/orchestration/spec.md`, `openspec/specs/artifacts/basis/spec.md`, `openspec/specs/artifacts/decision-brief/spec.md`, `openspec/specs/artifacts/scenarios/spec.md`, `openspec/specs/cockpit/decision-ui/spec.md`, `openspec/specs/cockpit/live-ui/spec.md`, `openspec/specs/cockpit/projection/spec.md`, `openspec/specs/cockpit/workspace-ui/spec.md`, `openspec/specs/platform/deployment/spec.md`, `openspec/specs/platform/host-boundary/spec.md`, `openspec/specs/platform/host-runtime/spec.md`, `openspec/specs/run/gates/spec.md`, `openspec/specs/run/lifecycle/spec.md`, `openspec/specs/run/protocol/spec.md`, `tests/lib/cockpit/retired-entry-carrier.e2e.ts`
- 验收面: L0, L1
- 证据等级: accepted-contract consistency
- 失败类: schema / taxonomy / drift
- 选层理由: `openspec validate --specs --strict`, `spec-trace.spec.ts`, `doc-contract.spec.ts`, `authority.spec.ts`, and `verify --strict-warnings` verify every structural invariant directly without browser overhead.
- 台阶: 2
- 实际跑了什么: `npx openspec list --specs --json` (20 capabilities); `npx openspec validate --specs --strict` (20/20 passed, 0 failed); `pnpm openspec:check` (PASS, 0 warnings); `pnpm verify --strict-warnings` (32/32 PASS, 0 warnings after restoring 3 audit clauses); `pnpm test:spec` (187/187 files, 1890 cases PASS); `pnpm test:checks` (119/119 files, 1021 cases PASS); `pnpm test:e2e` (68/69 before updating `tests/lib/cockpit/retired-entry-carrier.e2e.ts`, then `npx vitest run tests/contracts/spec-trace.spec.ts tests/contracts/doc-contract.spec.ts tests/contracts/authority.spec.ts tests/lib/cockpit/retired-entry-carrier.e2e.ts` 4/4 files, 46/46 PASS); `git status -s packages/bizsim-pack/ vendor/dsh/` (empty — zero runtime/vendor edits).
- 证据坐标: `runtime/reports/verify/2026-12-26T07-43-49-708Z.json`, `openspec/CAPABILITIES.md`, `docs/reference/spec-trace.md`, `openspec/changes/archive/STATUS.md`, `openspec/changes/openspec-specs-20cap-rebaseline/design.md`.
- 先红检查: `T-028` live baseline audit before rebaseline (`platform/host-boundary` 22/25 + 15 commits, `cockpit/ui` 18/25 / 28.4 KB + 16 commits, `openspec/changes/archive` 101 dirs warning cleared by GC commit `f6d0d229`).
- 未执行的检查: `pnpm test:client:whole`, `pnpm test:page:dsh` (zero runtime/UI code edits).
- 删除项: removed `openspec/specs/cockpit/ui/` (split into `cockpit/{workspace-ui,live-ui,decision-ui}`) and folded fragmented micro-requirements across `platform/host-boundary`, `cockpit/projection`, `run/protocol`, and `agent/orchestration`.
- 独立审计: `auditor: subagent:1f547601-d7fe-4c50-be1c-14fec0491806` (`VERDICT: APPROVED` on `c9c60b74`; 20 specs, 164 reqs `<= 13/25`, 274/274 scenarios verbatim intact, 0 `cockpit/ui` refs in live specs, 0 blockers; human `review: user` approved by `bowhead` on 2026-12-26).

## Deviation Register

- none: scoped strictly to specification taxonomy and governance pointers

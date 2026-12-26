# Proposal: openspec-specs-20cap-rebaseline

## Why

Since the 2026-11-30 controlled rebaseline (`04611805`, 5 domains / 17 capabilities / 138 requirements), `openspec/specs/` has grown to 17 capabilities / 179 requirements / 2,322 lines and triggered `T-028`:
- `platform/host-boundary` reached 22/25 requirements (15 spec-touching commits since 2026-11-30), mixing static/boot host boundaries, six fragmented `cordis.patch.yml` default toggles, and live runtime services/tools/guards/breaker/receipts.
- `cockpit/ui` reached 18/25 requirements and 28.4 KB (16 spec-touching commits since 2026-11-30), mixing shell/Cases/onboarding, live conversation observation, and Decision Desk/sandboxes — with 6 more upcoming changes targeting it.
- `run/protocol` (18) and `agent/orchestration` (15) carry fragmented micro-requirements that fold cleanly in place without dropping any scenario.
- Four requirements live in the wrong capability: `platform/deployment` #14 (bundle chrome rows), `artifacts/basis` #9 (restricted shell fence), `run/gates` #14 (simulation method registry), and `run/protocol` #18 (case move writer lock).

This `class: protected` controlled rebaseline executes the 9-step checklist in `openspec/CAPABILITIES.md` against zero active changes, creating a clean, future-proof 5-domain / 20-capability layout (164 requirements, every capability `<= 13/25`) with zero runtime code edits.

## 可观察断言

- 入口: `openspec list --specs --json`, `openspec validate --specs --strict`, `pnpm openspec:check`, `pnpm verify --strict-warnings`
- 看到: `openspec/specs/` contains exactly 20 nested capabilities across the 5 existing domains (`platform`, `agent`, `run`, `artifacts`, `cockpit`) with 164 requirements (every capability `<= 13/25`, every requirement body `<= 500` chars), `cockpit/ui` removed, all 4 misplaced requirements relocated, `CAPABILITIES.md` and `docs/reference/spec-trace.md` 1:1 synced, and 6 affected `待落地` issues updated
- 反例: Any residual `openspec/specs/cockpit/ui/` directory, any dropped scenario/invariant, any `spec-trace.md` mismatch, any static inventory count in canonical docs, any `CHARTER.md` line count above 135, or any file changed under `packages/bizsim-pack/` or `vendor/dsh/`

## What Changes

- Split `platform/host-boundary` (22) into `platform/host-boundary` (10, static/boot boundary + 2 consolidated `cordis.patch.yml` requirements absorbing `platform/deployment` #14) and `platform/host-runtime` (8, runtime services/tools/guards/anchor/breaker/present receipt/zero-approval + folded `artifacts/basis` #9 shell fence).
- Split `cockpit/ui` (18) into three user-journey capabilities: `cockpit/workspace-ui` (7), `cockpit/live-ui` (5), and `cockpit/decision-ui` (6), removing `openspec/specs/cockpit/ui/`.
- Consolidate in place: `cockpit/projection` (14 → 13), `run/protocol` (18 → 12, relocating #18 into `run/lifecycle` #7), `run/gates` (14 → 13, relocating #14 into `artifacts/scenarios`), `artifacts/basis` (9 → 8), `artifacts/scenarios` (5 → 6), and `agent/orchestration` (15 → 13).
- Update `openspec/CAPABILITIES.md` (20-row catalog + 3 anti-rot rules), `docs/reference/spec-trace.md` (164 1:1 proof rows), `CHARTER.md` (§17 link), `docs/architecture/{cockpit,overview}.md`, `openspec/rejected/{cockpit,platform}.md`, `openspec/changes/archive/STATUS.md`, and 6 affected `待落地` issue cards.
- 明确不做：不修改 `packages/bizsim-pack/` 或 `vendor/dsh/` 下任何代码与配置，不改变任何产品运行时行为，不提前创建 `run/ingest` 或 `agent/evaluation` 空壳目录，不在本次变更中绕过人类 `review: user` 终审。

## Capabilities

- `platform/host-boundary` (10), `platform/host-runtime` (new, 8), `platform/deployment` (13), `cockpit/projection` (13), `cockpit/workspace-ui` (new, 7), `cockpit/live-ui` (new, 5), `cockpit/decision-ui` (new, 6), `cockpit/ui` (removed), `run/protocol` (12), `run/lifecycle` (11), `run/gates` (13), `artifacts/basis` (8), `artifacts/scenarios` (6), `artifacts/decision-brief` (12, Purpose link only), `agent/orchestration` (13).

## Impact

- Owner files: `openspec/specs/**`, `openspec/CAPABILITIES.md`, `docs/reference/spec-trace.md`, `CHARTER.md`, `docs/architecture/{cockpit,overview}.md`, `openspec/rejected/{cockpit,platform}.md`, `openspec/changes/archive/STATUS.md`, `tests/lib/cockpit/retired-entry-carrier.e2e.ts`, `_backlog/issues/2026-12-26-0{1,3,4,5,6,7}-*.md`
- Compatibility: zero runtime, schema, or data compatibility impact; historical archive entries retain original paths safely under `removedRequirementErrors` and `everTracked` `docs-links` checks.
- Acceptance: `openspec list --specs --json`, `openspec validate --specs --strict`, `pnpm openspec:check`, `pnpm verify --strict-warnings`, `pnpm test:spec`, `pnpm test:checks`, `pnpm test:e2e`, independent `research` subagent audit, and human `review: user` before archive.

## Decomposition

- source_issue: `2026-12-26-openspec-specs-20cap-rebaseline`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: per `openspec/CAPABILITIES.md`, a controlled rebaseline must rebuild capability paths, Catalog, `spec-trace.md`, and cross-links atomically in one `class: protected` change so no split-brain taxonomy state exists.
- not_split_because: capability directories, Catalog rows, proof-table rows, and doc links are mutually invariant.
- landing_order: 1/1

## Change Focus

- primary owner: `openspec/specs/` and `docs/reference/spec-trace.md`
- seam: gate
- bounded question: how to execute a lossless, zero-runtime-change controlled rebaseline from 17 to 20 nested capabilities (179 → 164 requirements) across the 5 existing domains?
- adjacent contracts: `openspec/CAPABILITIES.md`, `CHARTER.md`, `checks/gates/openspec.ts`, `tests/contracts/spec-trace.spec.ts`, `tests/contracts/doc-contract.spec.ts`, `tests/contracts/authority.spec.ts`
- evidence seam: `openspec validate --specs --strict`, `pnpm openspec:check`, `pnpm verify --strict-warnings`, `pnpm test:spec`, `pnpm test:checks`, `pnpm test:e2e`
- not in scope: any edit under `packages/bizsim-pack/` or `vendor/dsh/`, or any runtime behavior change
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- approver: human: bowhead
- date: 2026-12-26
- decision: approved
- conditions: pure spec and governance controlled rebaseline (zero edits under packages/bizsim-pack/ or vendor/dsh/), lossless requirement mapping, full strict validation and test suite green, human review: user before archive
- rejected_impact: R-048

## Routing

- class: protected
- single home: `openspec/specs/` and `openspec/CAPABILITIES.md`
- discovery entry: `openspec/CAPABILITIES.md`
- earliest capture layer: `openspec validate --specs --strict` and `tests/contracts/spec-trace.spec.ts`

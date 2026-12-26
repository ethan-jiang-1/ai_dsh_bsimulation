# Tasks

## 1. Posture `bp_only` Enforcement & `v14+` Panel Guard

- [x] 1.1 Add RED tests in `tests/lib/run/posture.spec.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/method/research.e2e.ts`, and `tests/lib/gates/artifact-gates.spec.ts` and confirm RED.
- [x] 1.2 Implement `WEB_POSTURE_UNREADABLE`/`WEB_BP_ONLY` in `contracts.ts`, `readEvidencePosture` in `posture.ts`, `webEgressDecision` in `egress.ts`, `assertResearchAllowedByPosture` in `commands/research.ts`, `writeFrame` option in `tests/helpers/bundle/frame.ts` (updating `research.e2e.ts` and `concurrency.e2e.ts`), and `v14+` `basis_refs` + anti-anchoring in `gates/panel.ts`.
- [x] 1.3 Run targeted Vitest suites, `pnpm test:spec`, `pnpm test:e2e`, and `pnpm verify --strict-warnings`.

## 2. Sighting

- [x] 2.1 Real entry: `webEgressDecision`, `bsim research plan|approve`, and `bsim check --gate panel`.
- [x] 2.2 Falsifier: `bp_only` case attempting `web_fetch` / `research plan` denies; `v14` `panel/brief.md` with `- Recommendation: conditional_go` or `B-999` fails `checkPanel`.

## Delivery Record

- 外部行为: enforces `evidence: bp_only` and fail-closed unreadable `frame/GOAL.md` posture in `webEgressDecision` (`BIZSIM_WEB_BP_ONLY`, `BIZSIM_WEB_POSTURE_UNREADABLE`) and `bsim research plan|approve`, and upgrades `v14+` `checkPanel` to verify verdict `basis_refs` against `basis/basis.json` and reject anchoring conclusion labels or leaked recommendation/verdict enums in `panel/brief.md` (`v7–v13` exempt).
- 影响面: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/lib/posture.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/scripts/bsim/commands/research.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `tests/helpers/bundle/frame.ts`, `tests/lib/run/posture.spec.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/method/research.e2e.ts`, `tests/cli/concurrency.e2e.ts`, `tests/lib/gates/artifact-gates.spec.ts`, `tests/lib/gates/gates.spec.ts`, `tests/lib/gates/bilingual-gates.spec.ts`, `tests/lib/gates/grammar-corpus.spec.ts`, `tests/cli/commands.spec.ts`, `tests/lib/run/round1-protocol-evidence.spec.ts`, `tests/lib/run/round2-writer-roundtrip.spec.ts`, `tests/lib/run/state-sequence-invariants.spec.ts`
- 验收面: L0, L3
- 证据等级: deterministic test
- 失败类: posture bypass / blind-review anchoring / fabricated `basis_refs` / symlinked `GOAL.md`
- 选层理由: in-process Vitest (`posture`, `egress`, `artifact-gates`) + CLI e2e (`research`, `concurrency`) directly exercise every public guard and gate seam
- 台阶: 2
- 实际跑了什么: `pnpm build:pack`, `npx vitest run` targeted (8/8, 172/172 PASS), `pnpm test:e2e` (74/74, 685/685 PASS), `pnpm test:spec` (182/189 then 7/7 updated fixtures 89/89 PASS), `pnpm verify --strict-warnings`
- 证据坐标: `tests/lib/run/posture.spec.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/method/research.e2e.ts`, `tests/lib/gates/artifact-gates.spec.ts`, `runtime/logs/change2-e2e.log`
- 先红检查: confirmed 4/4 new assertions RED before production edits (`posture.spec.ts`, `egress.spec.ts`, `artifact-gates.spec.ts`, `research.e2e.ts`).
- 未执行的检查: `pnpm test:checks`, `pnpm test:client:whole`, `pnpm test:page:dsh`, `pnpm test:mutants`, live LLM turns (deferred to Change 3/3 / full closeout).
- 删除项: 无可删项（本片新增 fail-closed `bp_only` 围栏与 `v14+` 盲评防锚定，复用单一 `readEvidencePosture` 读取器）。

## Deviation Register

- none: scoped directly to Change 2/3 of Issue `04`.

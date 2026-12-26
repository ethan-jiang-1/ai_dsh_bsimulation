# Tasks

## 1. Live Projection Counts, Tool Cards, Self-Heal Summary & 3-Stage BriefPulse

- [x] 1.1 Add RED tests in `tests/lib/cockpit/projection-v9.spec.ts`, `tests/contracts/cockpit-expert-onboarding.spec.ts`, `tests/contracts/cockpit-documents.spec.ts`, and `tests/contracts/cockpit-surface-parity.spec.ts` (5/62 RED confirmed in `wt-06-live`).
- [x] 1.2 Implement `reliability.validation` hook/finding counts, `BizSimToolCard` top-2 values & humanized `hints[]`, `ExpertToolCard` passive summaries + streaming skeleton, `process.tsx` self-heal line above `<details>`, and 3-stage `BriefPulse`; cherry-picked `ec3654b8` resolving additive dictionary blocks cleanly.
- [x] 1.3 Verify `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:client:whole`, `pnpm test:page`, and `pnpm verify --strict-warnings` on `master`.

## 2. Sighting

- [x] 2.1 Real entry: `/bizsim/projection`, `BizSimToolCard`, `ExpertToolCard`, `Process` tab, and live right-sidebar `BriefPulse`.
- [x] 2.2 Falsifier: raw `breaker.signature` and gate codes remain strictly inside `<details className="bsim-tech">`; malformed `VALIDATE.md` degrades metrics to `null` without losing `verdict`.

## Delivery Record

- 外部行为: `RunProjection.reliability.validation` exposes read-only `hooks_passed`, `hooks_total`, and `findings_by_severity` with zero extra disk reads; `BizSimToolCard` renders top 2 recalculated values and humanized `hints[]` issue categories; `ExpertToolCard` renders passive-cache `validator`/`critic` summaries with fixed-height streaming skeleton; `process.tsx` renders a single plain-language self-heal & breaker summary line above `<details className="bsim-tech">` (`R-042`); `BriefPulse` uses a 3-stage layout (`facts` -> `check` -> `next`).
- 影响面: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/src/client/contract/studio.css`, `packages/bizsim-pack/src/client/expert/tool-views.tsx`, `packages/bizsim-pack/src/client/process/process.tsx`, `packages/bizsim-pack/src/client/decision/brief.tsx`, `tests/lib/cockpit/projection-v9.spec.ts`, `tests/contracts/cockpit-expert-onboarding.spec.ts`, `tests/contracts/cockpit-documents.spec.ts`, `tests/contracts/cockpit-surface-parity.spec.ts`
- 验收面: L0, L1, L3
- 证据等级: deterministic test
- 失败类: missing live validation counts / opaque tool cards / raw gate-code leak / streaming flicker
- 选层理由: `projection-v9`, `cockpit-expert-onboarding`, `cockpit-documents`, `cockpit-surface-parity`, `test:client:whole`, and `test:page` exercise projection parsing, live card states, `R-042` disclosure hygiene, and DOM geometry directly
- 台阶: 2
- 实际跑了什么: `BSIM_TEST_WORKERS=5 pnpm test:spec` (PASS, 179s); `BSIM_TEST_WORKERS=5 pnpm test:e2e` (PASS, 194s); `pnpm test:client:whole` (PASS, 18s); `pnpm test:page` (PASS, 5s); `pnpm verify --strict-warnings` (32/32 PASS)
- 证据坐标: `runtime/logs/i06c1-spec.log`, `runtime/logs/i06c1-e2e.log`, `runtime/logs/i06c1-whole.log`, `runtime/logs/i06c1-page.log`, `runtime/logs/i06c1-verify.log`
- 先红检查: confirmed 5/62 RED in `wt-06-live` across `projection-v9.spec.ts`, `cockpit-expert-onboarding.spec.ts`, `cockpit-documents.spec.ts`, and `cockpit-surface-parity.spec.ts`
- 未执行的检查: `pnpm test:checks`, `pnpm test:page:dsh`, `pnpm test:mutants` (live DSH page check & consolidated audit run in Change 2/2 of Issue `06`; CI owns mutants), live LLM turns
- 删除项: 移除 `BizSimToolCard` / `ExpertToolCard` 仅展示裸状态与计数的信息断层，替换为零二次请求的数值摘要、人话问题分类与固定高度流式骨架。

## Deviation Register

- none: scoped directly to Change 1/2 of Issue `06`.

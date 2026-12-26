# Proposal: live-projection-and-tool-cards

## Why

During live runs, `BizSimToolCard` and `ExpertToolCard` showed bare statuses/counts without recalculated values or humanized failure categories, `process.tsx` hid self-heal interceptions inside folded technical details, `BriefPulse` lacked a clear 3-stage layout, and `RunProjection.reliability.validation` lacked `hooks_passed`, `hooks_total`, and `findings_by_severity`.

## 可观察断言

- 入口: 主投影 `/bizsim/projection`、`BizSimToolCard`、`ExpertToolCard`、`process.tsx` 过程页与右侧栏 `BriefPulse`
- 看到: `reliability.validation` 携带 `hooks_passed`/`hooks_total`/`findings_by_severity`（零二次请求）；`BizSimToolCard` 显示前 2 项重算值及人话 `hints[]` 分类；`ExpertToolCard` 补齐 `critic`/`validator` 摘要与流式骨架；`process.tsx` 在 `<details className="bsim-tech">` 上方渲染一行自愈与重试/熔断提示（门禁码留折叠内）；`BriefPulse` 呈现三段式脉冲
- 反例: `process.tsx` 主视图倾倒原始门禁码；流式阶段 `ExpertToolCard` 剧烈闪烁；缺失 `VALIDATE.md` 抛错

## What Changes

- Extend `RunProjection.reliability.validation` (`hooks_passed`, `hooks_total`, `findings_by_severity`) parsed from the same `VALIDATE.md` read inside `selectLatestPevLane` (zero extra disk reads/fetches); keep `breaker` (`kind`/`gate`/`warning`) at top-level `ProjectionData.breaker`.
- Upgrade `BizSimToolCard` (top 2 recalculated values, humanized `hints[]` categories) and `ExpertToolCard` (passive projection cache summaries for `validator`/`critic`, stable `.bsim-expert-skeleton` while streaming).
- Add single `.bsim-self-heal-line` above `<details className="bsim-tech">` in `process.tsx` (`R-042`) and upgrade `BriefPulse` (`brief.tsx`) to 3-stage layout (`facts` -> `check` -> `next`).
- 明确不做：不改 `vendor/dsh/`、`preset.patch.yml`、`routes.ts`、`studio.ts`、`brief.tsx` 绑定循环或 `doc-actions/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/projection`: `reliability.validation` adds read-only `hooks_passed`, `hooks_total`, and `findings_by_severity`
- `cockpit/live-ui`: `BizSimToolCard`, `ExpertToolCard`, `process.tsx`, and `BriefPulse` surface humanized live summaries and self-heal status without extra fetches

## Impact

- Owner files: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/client/contract/{types,dictionaries-zh,dictionaries-en,studio.css}`, `packages/bizsim-pack/src/client/expert/tool-views.tsx`, `packages/bizsim-pack/src/client/process/process.tsx`, `packages/bizsim-pack/src/client/decision/brief.tsx`
- Compatibility: optional nullable fields degrade cleanly when `VALIDATE.md` is absent or malformed
- Acceptance: `tests/lib/cockpit/projection-v9.spec.ts`, `tests/contracts/cockpit-expert-onboarding.spec.ts`, `tests/contracts/cockpit-documents.spec.ts`, `tests/contracts/cockpit-surface-parity.spec.ts`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm verify --strict-warnings`

## Decomposition

- source_issue: `2026-12-26-06-cockpit-trust-proof-and-clean-export`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: splits live projection/tool-cards/self-heal (`cockpit/projection`, `cockpit/live-ui`) from static decision trust proof & clean export (`cockpit/decision-ui`, `artifacts/decision-brief`) per `R-049`
- not_split_because: one coherent live observation surface within `2` capabilities and `4` MOD requirements
- landing_order: live-projection-and-tool-cards -> decision-trust-proof-and-clean-export

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/projection.ts` + `packages/bizsim-pack/src/client/{expert/tool-views,process/process,decision/brief}.tsx`
- seam: ui
- bounded question: Do live tool cards, `process.tsx`, and `BriefPulse` explain validation progress, repair hints, and self-healing in plain language with zero extra fetches?
- adjacent contracts: `platform/host-runtime` (`breaker` snapshot & `hints[]`)
- evidence seam: `projection-v9.spec.ts`, `cockpit-expert-onboarding.spec.ts`, `pnpm test:client:whole`, `pnpm test:page`
- not in scope: `deriveTrustProof`, `SensitivityTornado`, `PanelSpectrumMatrix`, clean one-pager export, `brief.tsx` reconnect state machine
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/projection.ts` + `packages/bizsim-pack/src/client/expert/tool-views.tsx` + `src/client/process/process.tsx`
- discovery entry: `/bizsim/projection`, live tool cards, `Process` tab, live right-sidebar `BriefPulse`
- earliest capture layer: Vitest (`projection-v9`, `cockpit-expert-onboarding`, `cockpit-surface-parity`), whole-client, and DOM replay

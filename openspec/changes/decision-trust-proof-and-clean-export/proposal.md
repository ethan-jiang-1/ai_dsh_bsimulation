# Proposal: decision-trust-proof-and-clean-export

## Why

Decision Desk lacked a verifiable top-level trust proof strip derived from real gates/receipts (and honest neutral status on the offline `cafe-payback` specimen), expandable `B-*` evidence coverage, numeric provenance badges, plain-language human decision timelines, honest `SensitivityTornado` / `PanelSpectrumMatrix` visuals, boundary/red-line placement next to `adopt`, and a clean bilingual one-pager copy/export path sharing `pack.ts`'s rendering core.

## 可观察断言

- 入口: 决策台首屏四项验真条、`EvidenceCoverageBar`、`SensitivityTornado`、`PanelSpectrumMatrix`、拍板区、`GET /bizsim/final?format=clean`、「复制一页纸」按钮与 `bsim pack`
- 看到: `deriveTrustProof` 派生四项真实凭证（`cafe-payback` 离线示例呈中性态）；`EvidenceCoverageBar` 可页内展开三组 `B-*`；拍板区全双语人话化（`DEC-*`/`call_id` 收作角标/悬停）且 `not_done`/`criticalOpenBlocksAdopt` 紧贴选项；`SensitivityTornado` 跨量纲/单行退化为阈值卡（覆盖全 5 类 `EFFECT_KINDS`）；`PanelSpectrumMatrix` 规范双语席位名与双面依据/盲评直达；「复制一页纸」无注释/无哈希/无英文枚举且带四项诚实核验页脚，次级保留「复制原始审计稿」
- 反例: `cafe-payback` 误亮红黄验真告警；跨量纲指标画虚假 100% 绿条；一页纸泄露 `<!-- bizsim:brief:start -->` 或 `conditional_go`；冷缓存/旧案点复制报错或为空

## What Changes

- Extract pure zero-Node `src/shared/executive-brief-export.ts` (`one_pager | board_memo | full_pack`, linked to `posture.output`, stripping HTML comments/64-hex digests/raw English enums, keeping 4-item honest footer), refactored into `src/lib/pack.ts` and served via `GET /bizsim/final?format=clean&mode=...` (graceful fallback on `schema < 9`/`not_ready`/missing structured JSON, preserving on-disk `FINAL.md` per `R-018`).
- Add Layer-0 `src/client/contract/trust-proof.ts` (`deriveTrustProof`, calm neutral state for `cafe-payback` offline specimen) and `src/client/contract/clean-export.ts` (registered in `src/client/README.md`).
- Upgrade Decision Desk (`dossier-sections.tsx`, `charts.tsx`, `doc-actions.tsx`): compact 4-proof strip + expandable drawer, expandable `EvidenceCoverageBar`, numeric provenance badges, plain-language decision timeline + `not_done`/`criticalOpenBlocksAdopt` beside `adopt`, honest `SensitivityTornado`, upgraded `PanelSpectrumMatrix`, and clean one-pager copy + secondary raw audit draft copy.
- 明确不做：不改 `vendor/dsh/`、`preset.patch.yml`、`brief.tsx` 或落盘 `deliverables/FINAL.md` 的 `R-018` 结构头；不另造第二套渲染器或重复 CLI 命令。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/decision-ui`: Decision Desk adds real gate-backed trust proof strip, expandable evidence coverage, plain-language decision timeline with `not_done`/red-line placement, honest `SensitivityTornado`/`PanelSpectrumMatrix`, and clean one-pager copy
- `artifacts/decision-brief`: shared pure executive brief export renderer powers `bsim pack`, `GET /bizsim/final?format=clean`, and Layer-0 copy with 4-item honest footer and graceful fallback

## Impact

- Owner files: `packages/bizsim-pack/src/shared/{contracts,executive-brief-export}.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/cockpit/{routes,projection}.ts`, `packages/bizsim-pack/src/client/contract/{trust-proof,clean-export,types,dictionaries-zh,dictionaries-en,studio.css}`, `packages/bizsim-pack/src/client/decision/{charts,dossier-sections}.tsx`, `packages/bizsim-pack/src/client/doc-actions/doc-actions.tsx`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/src/README.md`, `tests/lib/README.md`
- Compatibility: `GET /bizsim/final` default (`raw`) preserves `R-018`; `bsim pack` default CLI preserves `BUG-415` audit digest/tokens; `schema < 9`/`not_ready`/cold-cache fall back cleanly to raw `FINAL.md`
- Acceptance: `tests/lib/delivery/{executive-brief-export.spec,pack.e2e}.ts`, `tests/lib/cockpit/{cockpit.e2e,specimen.spec}.ts`, `tests/contracts/{cockpit-charts-whatif,cockpit-documents,cockpit-expert-onboarding,locale-copy-truth,client-modules}.spec.ts`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm test:page:dsh`, `pnpm verify --strict-warnings`

## Decomposition

- source_issue: `2026-12-26-06-cockpit-trust-proof-and-clean-export`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: groups static Decision Desk trust proof, visual honesty, and shared clean export into one coherent slice (`<= 2` capabilities, `3` MOD requirements) per `R-049`
- not_split_because: `clean-export.ts` consumes `executive-brief-export.ts` and `deriveTrustProof` consumes `reliability.validation` from Change 1/2
- landing_order: live-projection-and-tool-cards -> decision-trust-proof-and-clean-export

## Change Focus

- primary owner: `packages/bizsim-pack/src/shared/executive-brief-export.ts` + `packages/bizsim-pack/src/client/contract/{trust-proof,clean-export}.ts` + `src/client/decision/{charts,dossier-sections}.tsx`
- seam: ui
- bounded question: Does Decision Desk present honest gate-backed trust proofs, unbiased charts, plain-language human decisions, and a clean single-source executive one-pager copy?
- adjacent contracts: `cockpit/projection` (`reliability.validation`, `FINAL` route), `artifacts/basis`
- evidence seam: `executive-brief-export.spec.ts`, `pack.e2e.ts`, `cockpit-charts-whatif.spec.ts`, `cockpit-documents.spec.ts`, `pnpm test:client:whole`, `pnpm test:page:dsh`
- not in scope: `brief.tsx` reconnect state machine, `trajectory-diagnose.ts`, `probes/eval/`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `src/shared/executive-brief-export.ts` + `src/client/contract/{trust-proof,clean-export}.ts`
- discovery entry: Decision Desk dossier, `GET /bizsim/final?format=clean`, "复制一页纸" button, `bsim pack`
- earliest capture layer: Vitest (`executive-brief-export`, `cockpit-charts-whatif`, `cockpit-documents`), whole-client, `test:page`, and `test:page:dsh`

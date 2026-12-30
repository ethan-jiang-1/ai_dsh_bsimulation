# Proposal: guide-five-gate-pipeline-ux

## Why

The current `GuidePage` (`packages/bizsim-pack/src/client/intake/guide.tsx`) stacks six competing surfaces on one screen: a static non-interactive SVG diagram drawn to look like sliders/bars, a 4-step walkthrough defaulting to step ②, a 2-step tab-then-CTA demo selector, 3 usage tip cards, 4 guardrail cards, and 3 boundary cards. First-time business users report feeling overwhelmed ("不知所措"), while stripped-down prototypes without BizSim's governed process fail to earn executive trust. Rebuilding `GuidePage` as a single data-driven **5-gate hardcore simulation pipeline anatomy** (grounded in the Owner-approved v4 prototype) makes BizSim's rigor immediately legible and verifiable while automatically rendering any future 14-gate-verified `what-if v2` specimen added under `packages/bizsim-pack/specimens/`.

## 可观察断言

- 入口: 侧栏底部「推演原理与示例」、冷启动「怎么推演的？ ↗」链接或空会话第 3 张快捷卡「先看推演成品示例」（`GuidePage`）
- 看到: 顶部 3 个探索型 BP 案例切换胶囊（`bp-hardtech-mfg` / `bp-ai-saas-launch` / `bp-chain-expansion`）+ 唯一 5 关硬核流程轨（① 拆依据锁底牌 → ② What-If 因果引擎 → ③ 隔离反方事前验尸 → ④ 多席专家独立会诊 → ⑤ 决策简报由你拍板）；每关左说防普通 AI 缺陷的硬核铁律、右渲染来自 `/bizsim/projection?specimen=<id>` + `detail=studio` 的真实只读工件（第 2 关挂载根级真实 `WhatIfCausalLab`，第 3 关支持一键反方压力回灌重算，第 5 关支持点击核心判断展开证据溯源链与可选展开完整只读简报）；从快捷卡直进直接落在第 2 关实算台，离线或样本异常时诚实回退无 `<input>` 静态讲解。
- 反例: 删除 5 关流程轨（`data-guide-pipeline="true"`）、把第 2 关的 `renderFactorySlot` 挂载断开，或在离线回退态渲染出 `<input>` 滑块；`tests/contracts/cockpit-client.spec.ts` 与 `tests/contracts/dsh-whole-client-assembly.vitest.ts` 对应断言必须变红。

## What Changes

- Replace the stacked static-SVG + multi-card wall in `GuidePage` (`packages/bizsim-pack/src/client/intake/guide.tsx` + new same-domain `guide-gates.tsx`) with a single data-driven **5-gate hardcore pipeline anatomy** (`data-guide-pipeline="true"`, `data-guide-gate="1..5"`).
- Drive all 5 gates directly from `/bizsim/projection?specimen=<id>` and `detail=studio` (`useSpecimen(activeSpecimenId, true)`), with zero hardcoded specimen numbers:
  - Gate 1 (Basis & Freeze): real 3-color basis counts, basis ledger rows (`usable` / `conditional` / `missing` hard-locked), and `source_basis_digest` freeze bar.
  - Gate 2 (What-If Causal Engine): mounts the real interactive `WhatIfCausalLab` via root `SlotFactory` (`bizsim.studio.lab.host`) without `SessionProvider`.
  - Gate 3 (Isolated Red-Team Pre-Mortem): renders real `brief.against.red_team` failure modes and kill criteria, causal `tornado` sensitivity bars, `#1` variance driver, and a live in-memory stress-attack button recomputing via `compileCausalModel` + `evaluateCausalCompiled`.
  - Gate 4 (Multi-Seat Split Panel): renders real `studio.verdicts` / `brief.against.dissent` with unaveraged split stances, resolve conditions, and `brief.gaps`.
  - Gate 5 (Traceable Decision Brief & Human Call): renders `brief.call`, clickable `brief.crux` items expanding full provenance chains (`id ← formula_ref ← refs ← source_basis_digest`), `brief.instrument.not_done`, read-only `brief.ask` options, and an optional expandable full read-only dossier (`renderSpecimenDossier`).
- Preserve 1-click entry from Quickstart Card 3 (`guide.preview(id)` opens directly on Gate 2 interactive `WhatIfCausalLab`), keyboard navigation (`ArrowLeft`/`ArrowRight` across gates and specimens, `Escape` returning to prior panel without losing draft/attachments), strict read-only behavior (zero `session/create`, `session/prompt`, or `Cases` writes), and fail-closed static fallback (zero `<input>` sliders) on specimen error/offline.
- Update bilingual dictionaries (`dictionaries-zh-intake.ts`, `dictionaries-en-intake.ts`) with 100% key parity and update `surface.css` using strictly `--dsw-*` + `color-mix()` tokens (zero `#hex`).
- 明确不做：不修改 `vendor/dsh/`；不修改后端投影/HTTP 路由或 `bsim` 协议；不修改 `SettingsTab`、`Cases`、`DecisionView` 真实案件视图；不改动宿主机默认工作区或默认模型配置。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/workspace-ui`: Update the `GuidePage` scenarios under `Blank Lead Quickstart dock and case document actions stay scoped and draft-only` from the static SVG + 3-tip card stack to the data-driven 5-gate hardcore simulation pipeline anatomy while preserving root `SlotFactory`, slim Settings, read-only isolation, and static fail-closed fallback.

## Impact

- Owner files:
  - `packages/bizsim-pack/src/client/intake/guide.tsx`
  - `packages/bizsim-pack/src/client/intake/guide-gates.tsx` (new, same `intake` domain unit)
  - `packages/bizsim-pack/src/client/contract/surface.css`
  - `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`
  - `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`
  - `packages/bizsim-pack/src/client/contract/specimen-store.ts` (update `DEFAULT_SPECIMEN_ID` if needed; keep read-only fail-closed loader)
  - `tests/contracts/cockpit-client.spec.ts`
  - `tests/contracts/dsh-whole-client-assembly.vitest.ts`
  - `probes/e2e/ui-sweep.ts` (if guide CTA selector shifts)
- Compatibility: Strictly additive/replacement within `GuidePage` panel; preserves `GUIDE_ID`, `createGuide` public API (`open`, `preview`, `back`, `snapshot`, `subscribe`), `GuideFooter`, `EXPLORATORY_DEMO_IDS`, `data-guide-specimen`, and `Escape` return semantics.
- Acceptance: `pnpm build:pack`, `tests/contracts/cockpit-client.spec.ts`, `pnpm test:client:whole`, `pnpm verify:closeout`, and real-browser light/dark + 1280/390 sweep pass.

## Decomposition

- source_issue: `2026-12-30-guide-five-gate-pipeline-ux`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: All changes belong to one capability (`cockpit/workspace-ui`) and one page contract (`GuidePage`), with zero backend or protocol changes.
- not_split_because: The 5-gate rail, data-driven gate panels, bilingual copy, `--dsw-*` CSS, and updated tests form one indivisible UI behavior change.
- landing_order: guide-five-gate-pipeline-ux

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/intake/guide.tsx`
- seam: ui
- bounded question: How does `GuidePage` communicate BizSim's 5-gate governed simulation rigor and What-If causal engine directly from live specimen projections without clutter, jargon, or cross-domain coupling?
- adjacent contracts: `cockpit/projection` (consumed read-only via `/bizsim/projection?specimen=<id>` + `detail=studio`), `cockpit/decision-ui` (reuses keyed `bizsim.studio.lab` `'what-if'` via `STUDIO_LAB_HOST_FACTORY` and optional `renderSpecimenDossier` callback).
- evidence seam: `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/dsh-whole-client-assembly.vitest.ts`, `pnpm verify:closeout`, and `pnpm probe:ui-sweep -- --live`.
- not in scope: Host routes, `vendor/dsh/`, `SettingsTab`, `Cases`, `DecisionView`, workspace/model profile bootstrap.
- triggered policies: `CHARTER.md` §10 (bilingual parity), `openspec/policies/exploratory-bp-simulation.md`, `openspec/rejected/cockpit.md` (`R-037`, `R-038`, `R-042`).

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/intake/guide.tsx` + `guide-gates.tsx`
- discovery entry: `openspec/specs/cockpit/workspace-ui/spec.md`
- earliest capture layer: `tests/contracts/cockpit-client.spec.ts` + `tests/contracts/dsh-whole-client-assembly.vitest.ts`

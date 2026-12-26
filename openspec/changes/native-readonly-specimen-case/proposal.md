# Proposal: native-readonly-specimen-case

## Why

Change 1 (`brand-bilingual-and-anti-magic-hero`) shipped the bilingual brand, footer guide entry, and static 4-step walkthrough. Change 2 (`unit-payback-closed-formulas`) registered the four deterministic unit-payback formulas under `artifacts/scenarios`. The [approved IA-1 card](../../../_backlog/issues/2026-12-26-ux-v9-first-run-trust-and-brand.md) still requires AC4–AC5 and full AC6 verification: a validated, bundled read-only café specimen served safely through existing read routes, plus native `WhatIfLab` sensitivity sliders driven by closed registered formulas.

## 可观察断言

- 入口: Third intake card ("先看推演成品示例" / "Preview a sample brief") or the guide CTA, backed by `GET /bizsim/projection?specimen=cafe-payback` (`&detail=studio`) and `/bizsim/final?specimen=cafe-payback`.
- 看到: Native read-only `FullLifecycleDossier` renders the café 10-store vs 3-store pilot brief, 3-seat dissenting expert panel, Basis ledger, `bizsim/final?specimen=cafe-payback` link, and 3-slider `WhatIfLab` (`240` cups, `26` CNY, `75,000` CNY → `44,808` CNY/month, `18.97` months; `150`/`151` and `271`/`272` boundaries; Reset restores baseline).
- 反例: Tampered specimen, traversal/symlink escape, invalid driver spec, combined `specimen+run/session`, or `Cases` listing the specimen fails closed; when specimen fetch fails, the view falls back honestly to the static walkthrough with zero `<input>` sliders.

## What Changes

- Export hardened `mergeDriverDomain` and `isStepGridAligned` helpers from `packages/bizsim-pack/src/shared/what-if.ts` (consumed identically by host and client with zero clone debt).
- Support optional validated `drivers` lever specs in `scenarios/model.json` projected on `detail=studio`, add bilingual `studio.metric.*` and specimen copy keys, and extend `WhatIfLab` (`evaluateWhatIfDisplay`) to show unachievable payback and unrounded target/fixed-cost cues.
- Ship read-only bundled specimen `packages/bizsim-pack/specimens/cafe-payback/` (`v12`, `stress_test`, `closed`, `session_id: null`) validated against all 14 content/protocol `bsim check` gates and included under existing `shippedFiles` (`specimens/**`).
- Serve `?specimen=<id>` on existing read-only `/bizsim/projection` and `/bizsim/final` routes via `src/cockpit/specimen.ts` and `resolveSpecimenQuery` with strict slug validation, real-path containment, symlink/escape refusal, `specimen:<id>` path redaction, `FinalLink` specimen href, and zero registration in `Cases`.
- Upgrade `GuidePage` result mode to fetch `?specimen=cafe-payback` + `detail=studio` and mount native read-only `FullLifecycleDossier` + `WhatIfLab`, falling back to the static walkthrough on error.
- 明确不做：No new HTTP endpoint, no client-side shadow calculator, no case-file writes, no `Cases` registration, no composer draft autofill/submit, no `platform/distribution` contract change, and no `vendor/dsh` edits.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/projection`
- `cockpit/ui`

## Impact

- Owner files: `packages/bizsim-pack/src/shared/{what-if,contracts}.ts`, `src/lib/methods/{types,what-if}.ts`, `src/cockpit/{specimen,routes,studio}.ts`, `src/client/contract/{types,what-if-calc,specimen-store,primitives,dictionaries-{zh,en}-intake,studio.css,surface.css}`, `src/client/decision/studio-labs.tsx`, `src/client/intake/guide.tsx`, `src/client/registration.tsx`, `packages/bizsim-pack/specimens/cafe-payback/**`, `packages/bizsim-pack/package.json`, `checks/gates/pack.ts`, `checks/release/artifact.ts`, `packages/bizsim-pack/src/client/README.md`.
- Compatibility: existing `what-if` cases without `drivers` keep auto-derived bounds; `evaluateWhatIf` keeps omitting invalid/non-finite entries; existing 10 routes stay unchanged in count; `platform/distribution` already covers tracked runtime assets matching `shippedFiles`.
- Acceptance: AC4–AC5 and full AC1–AC6 regression via `specimen.spec.ts`, `cockpit-studio.spec.ts`, `cockpit-charts-whatif.spec.ts`, `dsh-whole-client-assembly.vitest.ts`, `pnpm test:page`, `pnpm test:page:dsh`, isolated GUI sighting, and `pnpm verify:closeout`.

## Decomposition

- source_issue: `2026-12-26-ux-v9-first-run-trust-and-brand`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: Change 1 delivered brand, entries, and static guide; Change 2 registered the four closed unit-payback formulas (`artifacts/scenarios`); Change 3 lands the validated specimen bundle, read-only projection seam, and native interactive `WhatIfLab` (`cockpit/projection`, `cockpit/ui`).
- not_split_because: Specimen bundle, read-only route, declared drivers, and native `WhatIfLab` view form one end-to-end verifiable read-only specimen path.
- landing_order: brand-bilingual-and-anti-magic-hero → unit-payback-closed-formulas → native-readonly-specimen-case

## Change Focus

- primary owner: cockpit/projection
- seam: protocol
- bounded question: Can a first-time owner inspect and perturb a gate-validated bundled café specimen through native read-only BizSim routes and `WhatIfLab` without creating a case or writing disk?
- adjacent contracts: `cockpit/ui`.
- evidence seam: `bsim check` on bundled specimen, route handler adversarial tests, `WhatIfLab` unit/boundary tests, whole-client DSH assembly, `test:page` / `test:page:dsh`, isolated GUI sighting.
- not in scope: `vendor/dsh`, `src/lib/state.ts`, `src/lib/pack-id.ts`, `FINAL` provenance semantics, new endpoints, live submission, or `Cases` listing.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/zero-approval-runtime.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: cockpit/projection
- discovery entry: third intake card and guide CTA → `?specimen=cafe-payback`
- earliest capture layer: `tests/lib/cockpit/specimen.spec.ts` + `tests/contracts/cockpit-studio.spec.ts`

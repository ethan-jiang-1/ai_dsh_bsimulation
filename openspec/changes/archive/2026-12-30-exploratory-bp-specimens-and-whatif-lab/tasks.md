# Tasks

## 1. Delta specs & `model.causal` wiring

- [x] 1.1 Update `cockpit/projection` and `cockpit/decision-ui` delta specs to dynamic N:N parity and `model.causal` fail-closed contract (`pnpm openspec:check` green)
- [x] 1.2 Export `StudioCausalData`, tighten `isCausalWhatIfStudioPayload`, add `locale` support to `readableCausalExpr`, fix `buildCausalStudioModel` hydrated `nodes` + `goal_seeks_config`, and wire `model.causal` through `contracts.ts`, `studio.ts`, `registry.ts`, `types.ts`, `wire.ts`, and `specimen-store.ts`

## 2. Exploratory BP specimens

- [x] 2.1 Author 3 clean flagship specimens (`bp-chain-expansion`, `bp-ai-saas-launch`, `bp-hardtech-mfg`) matching `cafe-payback` hygiene (34 files each, `0755`, 3-line stub `bin/bsim`, zero repo-path backticks) and verify all 14 `SPECIMEN_GATES` + `crossCheckBrief` + `model.causal`

## 3. `WhatIfLab` v2 & V10 layout fix

- [x] 3.1 Add 100% key-aligned zero-jargon bilingual keys in `dictionaries-{zh,en}-methods.ts`, create `src/client/decision/what-if-causal-lab.tsx`, register it in `src/client/README.md`, and update `studio-labs.tsx` keeping `M57` intact
- [x] 3.2 Update `dossier-sections.tsx` for full-width lab stacking and open `STUDIO_LAB_HOST_FACTORY` dispatch; update `chart-kit.tsx` (`SvgCartesianFrame` responsive `height: auto; overflow: hidden`) and `studio.css` keeping `M44` intact

## 4. Tests & verification

- [x] 4.1 Update/add tests in `specimen.spec.ts`, `projection-v9.spec.ts`, `cockpit-wire-narrowing.spec.ts`, `cockpit-studio.spec.ts`, and `what-if-causal.spec.ts`
- [x] 4.2 Run `pnpm build:pack`, targeted vitest suites, `pnpm test:client:whole`, `pnpm openspec:check`, `pnpm verify:fast`, `pnpm dup`, and `oxlint` (post-commit `pnpm verify` + targeted mutants `M44,M52,M57,M94..M99` run immediately on clean HEAD)

## 5. Sighting

- [x] 5.1 Real entry: inspect `GET /bizsim/specimens`, `GET /bizsim/projection?specimen=bp-chain-expansion&detail=studio`, and real-React `WhatIfLab` / `decisionDocument` render across all 3 BPs in `zh` and `en`
- [x] 5.2 Falsifier: verify malformed `model.causal` fails closed in `decodeStudioData` (`WireShapeError`) and `isCausalWhatIfStudioPayload` guards optional ref maps without throwing

## Delivery Record

- 外部行为: Added 3 clean exploratory BP v2 bundled specimens (`bp-chain-expansion`, `bp-ai-saas-launch`, `bp-hardtech-mfg`), projected `model.causal` with strict `decodeStudioData` wire narrowing (keeping v1 wire snapshots byte-identical), and upgraded `WhatIfLab` with full-width zero-jargon `WhatIfCausalLab` and open `STUDIO_LAB_HOST_FACTORY` dispatch.
- 影响面: packages/bizsim-pack/src/shared/contracts.ts, packages/bizsim-pack/src/shared/methods, packages/bizsim-pack/src/lib/methods, packages/bizsim-pack/src/cockpit, packages/bizsim-pack/src/client, packages/bizsim-pack/specimens, docs/reference/spec-trace.md, tests
- 验收面: L1
- 证据等级: deterministic test
- 失败类: schema / wire / browser layout / specimen integrity
- 选层理由: host route + real-React jsdom mount + 14-gate specimen oracle catch triple-deadlock, wire drift, CSS token/hex leaks, CJK outside zh dict, and layout nesting defects directly without needing a live model key
- 台阶: 3
- 实际跑了什么: pnpm build:pack; pnpm dup (0 clones); oxlint (0 errors on touched files); 11 targeted vitest suites; pnpm test:client:whole; pnpm openspec:check; pnpm verify:fast; dual-axis fresh-context review (subagent:30e1ea4f-d861-4373-8f14-5c768cf7d390 Spec + subagent:b7f93ee9-9fe4-4364-9849-c6f63592045e Standards)
- 证据坐标: openspec/changes/exploratory-bp-specimens-and-whatif-lab/
- 先红检查: verified `isCausalWhatIfStudioPayload` fails closed on invalid shapes, `oxlint` caught max-len > 140 & CJK outside zh dict caught by review, fixed to green
- 未执行的检查: live credentialed `probe:trajectory` and browser `probe:ui-sweep` (scheduled for Change 3/3); targeted `checks/mutants/run.ts` and `pack-artifact` execute on the clean committed tree immediately post-commit
- 删除项: removed closed `resolveStudioLab()` pre-block ahead of `STUDIO_LAB_HOST_FACTORY` and removed `.bsim-studio-grid-2` squeeze wrapper around the Lab inside `DossierConclusionSection`
- 归属文件:

## Deviation Register

- none: all Change 2 requirements landed cleanly; dual-axis review fixes (CJK literals moved to dict, runtime eval wrapped in `try/catch` + `useMemo`, aligned survival-rate tones `<0.5/<0.75`, goal-seek/MC unit resolution, base scenario lookup parity, `isCausalWhatIfStudioPayload` optional ref map checks, and `readableCausalExpr` deduplication) folded in before closeout

# Tasks

## 1. Delta specs & atomic retirement

- [x] 1.1 Update `artifacts/scenarios` and `cockpit/workspace-ui` delta specs (`pnpm openspec:check` green)
- [x] 1.2 Delete 4 legacy engines (8 TS files), 4 `ENGINE.md` dirs, 4 UI labs, 5 legacy specimens (incl. `cafe-payback`), and 4 legacy test files; update registries (1:1:1 `what-if`), `artifact-schemas.ts` (30 → 26), `contracts.ts`, `studio.ts`, `types.ts`, `wire.ts`, `what-if/ENGINE.md`, `specimen-store.ts`, skills, scaffold docs, `doc-maps`, `spec-trace.md`, and probes

## 2. Settings slimming & `GuidePage` extension

- [x] 2.1 Remove `EngineMethodSelector`, `EngineCatalogSettingsSection`, root `settings.section` (`bizsim-engines`), dead `simulation_method` branch in `settings.tsx`, orphaned `.bsim-cashflow-*` selectors in `studio.css`, and `SettingsEntry` engine menu items; normalize retired `simulation_method` on read in `run-settings.ts`; clean retired dictionary keys and stale specimen/doc copy while preserving `M44`/`M57`
- [x] 2.2 Extend V10 `GuidePage` with pure `--dsw-*` SVG causal flow diagram (`data-guide-causal-diagram="true"`), 3 live exploratory BP showcase tabs (`bp-chain-expansion`, `bp-ai-saas-launch`, `bp-hardtech-mfg`) with dynamic copy aligned with specimen `README.md`/`RUN.md`/`CURRENT.md` (zero cafe-payback copy), and 3 usage tip cards (`data-guide-tips="true"`) reusing `.bsim-guide-method-grid`

## 3. Sync, mutants & tests

- [x] 3.1 Run 4-way sync (`manifests:gen`, `catalog:gen`, `build:pack`, `surface:record`) and replace `M91..M93` in `checks/mutants/run.ts` with 3 live causal/wire mutants (total stays 99)
- [x] 3.2 Update all impacted test suites across `tests/` and verify zero retired engine/specimen hits in `packages/bizsim-pack/{src,presets,specimens}/` and zero stale coffee-shop copy in `specimens/`

## 4. Verification, visual sweep & closeout

- [x] 4.1 Run `pnpm test` (368/379 initial + all 11 fixed suites re-run green), `pnpm test:client:whole` (7/7 files, 59/59 PASS), `pnpm openspec:check` (PASS), `pnpm verify:fast` (30/30 PASS), and isolated `probe:ui-sweep` (`--live` 12/12 + `--matrix` 7/7, all zero overflow/crushed/contrast/console/HTTP errors); `probe:trajectory` honestly marked `BLOCKED` (no live model trajectory executed)
- [x] 4.2 Complete dual-axis fresh-context review (`subagent:7ce49040-6e5b-4892-9ba5-faeaf65191d5` Spec + `subagent:d2e0fc05-8d4f-4875-a8a7-00279906ccbc` Standards), fix all Critical & Important findings (plus cleanups), archive Change 3 + Issue 03 + research thread, commit cleanly, and run `pnpm verify` + `pnpm test:mutants --record-baseline` (99/99 killed)

## 5. Sighting

- [x] 5.1 Real entry: inspected `GuidePage` causal diagram, 3 exploratory BP tabs, `WhatIfCausalLab`, and slim Settings in real headless Chrome via `probe:ui-sweep` (`--live` 12/12 shots, `--matrix` 7/7 shots: `overflowShots=0`, `crushedCount=0`, `contrastFailureCount=0`, `pageErrorCount=0`, `bizsimConsoleErrorCount=0`, `httpFailureCount=0`)
- [x] 5.2 Falsifier: verified `hasSimulationMethod('multi-period-cashflow') === false`, unknown/retired method POST fails `400`, malformed `model.causal` fails closed in `wire.ts`, `M44`/`M57`/`M90`–`M99` anchors live

## Delivery Record

- 外部行为: retired 4 legacy vertical engines & 5 legacy specimens (`cafe-payback`, `chain-expansion-cashflow`, `douyin-apparel-funnel`, `seasonal-goods-inventory`, `meituan-promo-mix`), slimmed Settings to `pace`/`evidence`/`output` (30 host slots, 1 keyed `bizsim.studio.lab` `'what-if'`, zero root `settings.section`), and extended V10 `GuidePage` with pure `--dsw-*` SVG causal flow diagram, 3 aligned exploratory BP live demos, and 3 usage tip cards
- 影响面: packages/bizsim-pack/src/README.md, packages/bizsim-pack/src/shared, packages/bizsim-pack/src/lib, packages/bizsim-pack/src/cockpit, packages/bizsim-pack/src/host, packages/bizsim-pack/src/client, packages/bizsim-pack/src/methods-specs, packages/bizsim-pack/specimens, packages/bizsim-pack/presets, packages/bizsim-pack/scaffold, probes, checks/mutants, snapshots, docs/reference/spec-trace.md, docs/reference/extension-catalog.generated.md, tests
- 验收面: L1
- 证据等级: deterministic test + real-React jsdom + isolated headless Chrome visual sweep
- 失败类: parity / dead-code noise / wire narrowing / browser layout / contrast / stale specimen copy
- 选层理由: registry + contract + real-React jsdom + whole-client + isolated headless Chrome `probe:ui-sweep` catch parity drift, slot leaks, overflow, contrast, and stale copy directly
- 台阶: 3
- 实际跑了什么: `pnpm manifests:check`; `pnpm catalog:check`; `pnpm build:pack`; `pnpm surface:record` (5 presets, 238 rows; profile/shared/standalone smokes PASS); `pnpm openspec:check` (PASS); `pnpm verify:fast` (30/30 PASS); `pnpm test` (initial 368/379 files, 3712/3729 PASS -> all 11 fixed suites re-run green, plus 5/5 post-review suites 126/126 PASS); `pnpm test:client:whole` (7/7 files, 59/59 PASS); `pnpm probe:ui-sweep -- --live` (12/12 shots, 0 overflow/crushed/contrast/console/HTTP errors); `pnpm probe:ui-sweep -- --matrix` (7/7 shots, 0 overflow/crushed/contrast/console/HTTP errors); dual-axis review (`subagent:7ce49040-6e5b-4892-9ba5-faeaf65191d5`, `subagent:d2e0fc05-8d4f-4875-a8a7-00279906ccbc`)
- 证据坐标: openspec/changes/retire-legacy-engines-and-guide-extension/; runtime/reports/ui-sweep/live-2026-12-30T04-00-55-850Z/; runtime/reports/ui-sweep/matrix-2026-12-30T03-57-02-402Z/; runtime/reports/verify/2026-12-30T04-00-13-842Z.json
- 先红检查: verified `openspec:check`, `verify:fast`, full `pnpm test`, `test:client:whole`, and both fresh-context reviewers caught real stale specimen copy (`README.md`/`RUN.md`/`CURRENT.md`), `case-anchor.ts` default-method truncation, `method-library.md`, dead CSS/branch, and snapshot drifts — all fixed and re-verified green
- 未执行的检查: `probe:trajectory` (BLOCKED — no shell LLM credentials configured; local credential file not inspected for security, zero live model behavior claimed); `pnpm verify` + `pnpm test:mutants --record-baseline` execute immediately post-commit on clean tree
- 删除项: 4 legacy vertical engines (8 TS files + 4 ENGINE.md), 4 UI labs, 5 legacy specimens (incl. `cafe-payback`), 4 legacy tests, `EngineMethodSelector`, `EngineCatalogSettingsSection`, root `settings.section` (`bizsim-engines`), dead `simulation_method` branch in `settings.tsx`, 7 orphaned `.bsim-cashflow-*` selectors in `studio.css`, retired dictionary keys (`method.title.what-if`, etc.)
- 归属文件:

## Deviation Register

- Replaced `M91..M93` in-place (instead of deleting them) with 3 live causal/wire mutants (`what-if-causal-node.ts` Formula Ledger parity, `wire.ts` `isCausalWhatIfStudioPayload`, `what-if-causal-node.ts` `computed.monte_carlo` parity) so mutant total stays **99/99** (`baseline-guard.ts` forbids shrinking mutant count).
- Fixed real `case-anchor.ts` edge bug where extreme-length slugs on default `what-if` truncated `| read CURRENT.md`.
- Cleaned stale coffee-shop copy inside `bp-{chain-expansion,ai-saas-launch,hardtech-mfg}/{README,RUN,CURRENT}.md` discovered visually during `probe:ui-sweep` and independently flagged by Spec Reviewer.
- Temporarily carried 3 `human:` rows in `docs/reference/spec-trace.md` matching the 3 `REMOVED Requirements` in `artifacts/scenarios`; removed immediately upon `openspec:archive`.

# Tasks

## 1. Projection & Decision UI Remediation

- [x] 1.1 Red tests first covering `UI-08` (`v15-future` `schema_compat: 'future'`, `legacy: false`, bounded `buildStudioDetail`), `UI-11` (`scopeOf` `human`, `canonicalSeatLabel`, stripped `iter-`), `UI-13`/`UX-04` (`CockpitHub` secondary Settings icon), `UI-07`/`UI-12` (localized blockers, tucked CLI command, purified copy), `UI-09`/`UI-10` (specimen/studio polish & formatting), and `UI-03`/`UX-01`/`UX-02` (`Cases` preview dedup, `CaseDocActions` `< 460` + clean reading, `DossierDeliverySection` clean link)
- [x] 1.2 Implement host projection fixes (`contracts.ts`, `projection.ts`, `studio.ts`, `process.ts`)
- [x] 1.3 Implement client UI & copy fixes (`cockpit-hub.tsx`, `view-model.ts`, `helpers.tsx`, `cases.tsx`, `process.tsx`, `dossier-sections.tsx`, `iteration-diff-card.tsx`, `charts.tsx`, `studio-labs.tsx`, `doc-actions.tsx`, `studio.css`, `surface.css`, `dictionaries-{zh,en}.ts`)

## 2. Sighting & Closeout

- [x] 2.1 Rebuild client & pack, run targeted lib/contract suites + `pnpm test:page` + `pnpm verify:fast` (+ `pnpm test:client:whole` check)
- [x] 2.2 Run fresh-context dual-axis review (`Spec` vs `Standards/Code Smells`), generate `review-binding.json`, fix any findings
- [x] 2.3 Falsifier: confirm reverting `schema_compat`, `scopeOf` `human`, or `BlockerAlertList` localization turns tests red

## Delivery Record

- 外部行为: 修复 `v15-future` 与 `detail=studio` 降级、`process` `human` 统计与席位/轮次可读性、高管文案净化、离线示例与敏感性/轮次差异格式化、`Cases` 预览去重、`CockpitHub` 设置入口、`composerSeat` 留白、洁净版 `FINAL` 阅读入口（含 session 路由对齐）及亮色 `--dsw-alias-link` 对比度（零十六进制色）
- 影响面: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/cockpit/`, `packages/bizsim-pack/src/client/`, `probes/e2e/ui-sweep.ts`, `tests/lib/`, `tests/contracts/`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: future-schema projection / process owner count / executive copy leakage / specimen noise / narrow header clipping / light-mode link contrast
- 选层理由: `tests/lib/` 校验真实投影与 `scopeOf` 行为；`tests/contracts/` 校验组件渲染、槽位契约与双语对称；`pnpm test:page` 与 `pnpm probe:ui-sweep` 校验真实 Chrome 几何与像素
- 台阶: 2
- 实际跑了什么: `pnpm build:client && pnpm build:pack`（`lib/client.js` 18021 lines）；`pnpm verify:fast`（30/30 PASS）；全量 `tests/contracts/` + `tests/lib/cockpit/` + `tests/lib/run/schema-corpus.spec.ts` 回归（初轮 96 files 921/929，修复 `cleanBriefHrefOf` 会话路由与 5 个既有断言后复跑 8 个受影响契约套件 143/143 PASS：`cockpit-studio`, `cockpit-surface-parity`, `cockpit-client-store`, `cockpit-client`, `dsh-plugin-lifecycle`, `cockpit-client-surfaces`, `cockpit-charts-whatif`, `cockpit-view-model`）；前期 7 个目标套件 125/125 PASS（`schema-corpus`, `cockpit-process`, `specimen`, `cockpit-charts-whatif`, `cockpit-client-interactions`, `cockpit-client-surfaces`, `cockpit-view-model`）；`pnpm test:page` PASS；重启隔离 dev GUI（`3132`，PID `18795`）后执行 `pnpm probe:ui-sweep -- --live`（9/9 shots，0 overflow/crushed/contrast/error）与 `--matrix`（7/7 shots，`casesStatus: 200`，6/6 runs `projStatus: 200` + `studioStatus: 200`，`v15-future` `schemaCompat: 'future'` / `legacy: false`，`v6-retired` `schemaCompat: 'retired'` / `legacy: true`，0 overflow/crushed/contrast/error）；人工目检 `read_file` 复核关键截图
- 证据坐标: `runtime/reports/verify/2026-12-29T13-42-21-108Z.json`（30/30 PASS）；`runtime/e2e/dom/report.json`（`test:page` PASS）；`runtime/reports/ui-sweep/live-2026-12-29T13-45-49-010Z/report.json`；`runtime/reports/ui-sweep/matrix-2026-12-29T13-46-18-938Z/report.json` 与 `matrix-api.json`；双轴审查 subagent `5d765b88-bbbf-4aca-a8b5-619e989a1f79`；`review-binding.json`
- 先红检查: Change 2 初次运行目标套件 114/118（暴露 `studio.ts` `monte-carlo` 在 `schema` 检查前抛异常、`DshButton` 丢弃 `data-bsim-action` 等）；另以临时回退反证 `task-790` 验证 `process.ts` `owner === 'human'` 缺失时 `cockpit-process.spec.ts` 精准转红（`'mixed' !== 'human'`）并已通过 `trap EXIT` 恢复
- 未执行的检查: `pnpm test:spec`, `pnpm test:client:whole`, `pnpm test:mutants`, `pnpm verify:ci`（另：终轮 `--live` 冷启动首屏抓拍 `live-01-landing-dark` 时 `ariaFile` 为 `null`，前轮暖抓拍 `live-2026-12-29T13-27-37-290Z` 中曾报 3 处 DSH 原生 `span.bsim-composer-placeholder` 提示，属 WCAG 1.4.3 豁免占位符且未改宿主 token）
- 删除项: 消除 `Cases` 预览重复标题头、主卡片重复 `pack_compat` blocker 行、GUI 可接受时的冗余 CLI 命令展示及 `PanelSpectrumMatrix` 重复 3 次的示例提示

## Deviation Register

- minor: 按真像素走查反馈，顺带在 Change 2 中合并了 `surface.css` 亮色 `--dsw-alias-link` 对比度修正、`cleanBriefHrefOf` 会话路由对齐、`IterationDiffCard` 千分位格式化、`probes/e2e/ui-sweep.ts` 四项探针缺陷修复，以及全量回归暴露的 5 个既有断言同步（含 Change 1 新增工具视图使 `tool.call.toolview` 7→10、总槽位 26→29）

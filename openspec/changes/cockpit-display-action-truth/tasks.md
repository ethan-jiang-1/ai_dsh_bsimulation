# Tasks

## 1. Red tests first

- [x] 1.1 Extend `tests/contracts/cockpit-client.spec.ts` (Gate 1 readable formatting, Gate 5 clean link) and `tests/contracts/dsh-whole-client-assembly.vitest.ts` (Gate 2 `bp-ai-saas-launch` KPI-unit swing, not `32996343.1%`) to fail on the GuidePage contradictions.
- [x] 1.2 Extend `tests/contracts/cockpit-client-surfaces.spec.ts` to fail on: pathless gate error rendering `（）`, the artifact hint promising Open/remaining content, same-version compatibility copy, read-only resume hint, blocked `block_disposition` guidance, and studio error raw text outside an expandable technical detail.
- [x] 1.3 Add a direct `formatCausalQuantity` compound-unit test; keep `CausalTornadoRow` / the persisted computed block unchanged.

## 2. Implementation

- [x] 2.1 Add a shared causal quantity formatter in `client/contract/format.ts`; preserve compound units and ratio period suffixes; use it in Guide and What-If Lab, and format Gate 1 numeric basis values with it.
- [x] 2.2 Derive the summary KPI unit from the selected summary node in the UI; render `swing` with that unit in Guide/Case Studio without changing `CausalTornadoRow` or persisted computed rows.
- [x] 2.3 Add `gateErrorText` and the localized no-file message; replace all gate-error call sites. Add a `StudioErrorNotice` summary/details presentation and use it in the Brief.
- [x] 2.4 Add `format=clean` to GuidePage Gate 5's clean link; correct the unreadable artifact hint; add same-version compatibility copy, read-only resume hint, and blocked CLI guidance without adding a write path.
- [x] 2.5 Update both dictionaries and the change's delta specs; add the spec-trace rows at archive merge.

## 3. Sighting and verification

- [x] 3.1 Build the client and restart the isolated E2E GUI; record the corrected Guide 1/2/5 and blocked/readonly Brief screenshots under `runtime/reports/ui-sweep/`.
- [x] 3.2 Run targeted contract tests, `pnpm test:client:whole`, `pnpm test:page`, `pnpm verify:fast`, and `pnpm verify:closeout --files <code+tests>`; record only what actually ran.
- [x] 3.3 Independent dual-axis review (Spec + Standards) after the diff is final: both APPROVED after the persisted-shape fix.

## Delivery Record

- 外部行为: Guide/Cases/Brief 的量纲、门禁/studio 错误、clean link、不可读提示、同版本漂移、只读/阻塞状态提示改为一致且真实的展示；不新增写入口，不改变旧单位校验结果。
- 影响面: `_backlog/issues/2026-12-31-cockpit-display-and-action-truth.md`, `_backlog/research/2026-12-31-post-ui-adjustment-e2e-audit/2026-12-31-e2e-audit-report.md`, `_backlog/research/2026-12-31-post-ui-adjustment-e2e-audit/post-ui-adjustment-e2e-audit.md`, `_backlog/research/2026-12-31-post-ui-adjustment-e2e-audit/README.md`, `_backlog/research/README.md`, `packages/bizsim-pack/specimens/bp-ai-saas-launch/scenarios/model.json`, `packages/bizsim-pack/specimens/bp-chain-expansion/scenarios/model.json`, `packages/bizsim-pack/specimens/bp-hardtech-mfg/scenarios/model.json`, `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/format.ts`, `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/decision/charts.tsx`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/client/decision/what-if-causal-lab.tsx`, `packages/bizsim-pack/src/client/intake/guide-gates.tsx`, `packages/bizsim-pack/src/shared/methods/what-if-causal.ts`, `tests/checks/README.md`, `tests/contracts/cockpit-client-surfaces.spec.ts`, `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/dsh-whole-client-assembly.vitest.ts`, `tests/lib/method/what-if-causal.spec.ts`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: browser / contract / copy
- 选层理由: client contract rendering catches the visible data/link/copy seam in-process; the real E2E sighting catches the actual page and routing context that unit tests cannot prove.
- 台阶: 2
- 实际跑了什么: `pnpm verify --strict-warnings`、`pnpm test:spec`、`pnpm test:e2e`、`pnpm test:client:whole`、`pnpm test:page`（`pnpm verify:closeout --files` receipt HIT）；`pnpm typecheck`；targeted `vitest`（4 files / 75 tests）；`pnpm verify:fast`；`pnpm openspec:check`。
- 证据坐标: `tests/contracts/cockpit-client.spec.ts`（Gate 1 readable values、Gate 5 clean link、compound-unit `formatCausalQuantity`）、`tests/contracts/cockpit-client-surfaces.spec.ts`（gateErrorText、StudioErrorNotice、unreadable hint、compat/readonly/blocked copy）、`tests/contracts/dsh-whole-client-assembly.vitest.ts`（Gate 2 KPI-unit swing）
- 先红检查: 实现前 targeted run：Gate 1 `8.00M CNY` assertion false；artifact hint 仍含“仍可打开”；同版本 compat 仍是旧 banner（3 failed）。实现后 targeted/whole-client 73 passed；旧 `case-robotics-pilot` 的 scenario gate 仍通过，确认未改变持久化 computed 形状。
- 未执行的检查: `test:checks` 未取得最终 receipt——仅 `tests/checks/dev/worktree.test.ts` 在当前 node_modules symlink 环境失败（与本 change 无关）；`test:mutants`/`export-dist` 按 dev-loop 留到 release。
- 删除项: 删除 `what-if-causal-lab.tsx` 与 `guide-gates.tsx` 两份重复的本地量纲 formatter（改为共享 `formatCausalQuantity`），并移除无文件名 gate error 的空括号展示路径。
- 归属文件:`_backlog/issues/2026-12-31-cockpit-display-and-action-truth.md`, `_backlog/research/2026-12-31-post-ui-adjustment-e2e-audit/2026-12-31-e2e-audit-report.md`, `_backlog/research/2026-12-31-post-ui-adjustment-e2e-audit/post-ui-adjustment-e2e-audit.md`, `_backlog/research/2026-12-31-post-ui-adjustment-e2e-audit/README.md`, `_backlog/research/README.md`, `packages/bizsim-pack/specimens/bp-ai-saas-launch/scenarios/model.json`, `packages/bizsim-pack/specimens/bp-chain-expansion/scenarios/model.json`, `packages/bizsim-pack/specimens/bp-hardtech-mfg/scenarios/model.json`, `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/format.ts`, `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/decision/charts.tsx`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/client/decision/what-if-causal-lab.tsx`, `packages/bizsim-pack/src/client/intake/guide-gates.tsx`, `packages/bizsim-pack/src/shared/methods/what-if-causal.ts`, `tests/checks/README.md`, `tests/contracts/cockpit-client-surfaces.spec.ts`, `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/dsh-whole-client-assembly.vitest.ts`, `tests/lib/method/what-if-causal.spec.ts`

## Deviation Register

- none: implementation matched design; requirements are MODIFIED existing requirements, so no new spec-trace row was needed.

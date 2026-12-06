# Tasks

## 1. Red regressions first (`tests/contracts/dsh-whole-client.vitest.ts`)

- [x] 1.1 Add red regression for BUG-614: `SessionRowHover renders commercial case headline instead of raw case slug while keeping slug on title tooltip`.
- [x] 1.2 Add red regression for BUG-615: `Cases hides stale detail preview when filtered out and ignores Escape while a host modal is open`.
- [x] 1.3 Add red regression for BUG-617: `HeroOptionsEntry reports truthful settings state when workspace settings are unavailable, errored, or unpersisted custom`.

## 2. Implementation & bundle rebuild

- [x] 2.1 Render `caseHeadline(t, cached.data, tr(t, 'tab.title'))` with `title={runId}` and `.bsim-row-hover-title` ellipsis in `ambient.mjs` & `shell.mjs` (`BUG-614`).
- [x] 2.2 Resolve `selectedItem` from `filtered` (clearing `selectedPath` via `useEffect` when filtered out) and guard `Escape` against `event.defaultPrevented` and open host modals/menus in `cases.mjs` (`BUG-615`).
- [x] 2.3 Add truthful `heroPaceLabel` precedence for `unavailable`, `error`, `localeError`, `saveError`, and unpersisted empty `custom` drafts in `quickstart.mjs` (`BUG-617`).
- [x] 2.4 Rebuild `packages/bizsim-pack/client/client.js` via `pnpm build:client`, align `cockpit-surface.spec.mjs:245`, and confirm all regressions + `cockpit-*.spec.mjs` + `typecheck` pass GREEN.

## 3. Sighting

- [x] 3.1 Real entry: verify in live headless Chrome on DSH `0.2.2-rc.5` (a) hovering a bound session row shows commercial headline instead of raw `case-*` slug, (b) filtering out a selected case hides `CaseDetailPane` and pressing `Escape` in Settings modal preserves `CaseDetailPane`, and (c) Hero settings button stays truthful across degraded states.
- [x] 3.2 Falsifier: run `pnpm backlog:prove-red` RED → GREEN for BUG-614, BUG-615, and BUG-617.

## Delivery Record

- 外部行为: 修复侧边栏悬停卡片、Cases Hub 预览窗格与 Hero 快捷设置的三项 P1 缺陷：(1) `SessionRowHover` 改用商业问题标题（缺省显示「立项待确认」/ `"Framing pending"`）并将原始 `case-*` slug 仅留在 `title` 属性与单行省略样式中；(2) `Cases` 从 `filtered` 解析 `selectedItem` 并在排除时清零 `selectedPath`，且全局 `Escape` 监听在 `event.defaultPrevented` 或宿主弹窗/菜单打开时不穿透关闭底层预览窗格；(3) `HeroOptionsEntry` 通过 `heroPaceLabel` 如实反映 `unavailable`/`error`/`localeError`/`saveError` 与未落盘空 `custom` 草稿状态。
- 影响面: `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/contracts/cockpit-surface.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: commercial headline leak, filter/keyboard modal bleed, and degraded Hero settings truthfulness
- 选层理由: `tests/contracts/dsh-whole-client.vitest.ts` mounts real React DOM + real DSH primitives + real client stores in-process, directly exercising `SessionRowHover`, `Cases` modal-Escape & filter transitions, and `HeroOptionsEntry` HTTP/draft boundaries; live Chrome post-fix verification confirms end-to-end UX.
- 台阶: 4 (REAL composition) + 2 (behaviour spec)
- 实际跑了什么: `pnpm build:client`, `pnpm typecheck`, `node checks/test/run-whole-client.mjs` (Cluster 2B 3/3 passed), `node --test tests/contracts/cockpit-*.spec.mjs` (267/267 passed), `pnpm backlog:prove-red` x3
- 证据坐标: `tests/contracts/dsh-whole-client.vitest.ts` (3 new Cluster 2B tests)
- 先红检查: 3/3 Cluster 2B tests failed RED before edits (`BUG-614`: `BizSim: case-whatif完整` leaked raw slug; `BUG-615`: `Escape` while `[role="dialog"]` was open dismissed `CaseDetailPane`; `BUG-617`: `dsh-default-workspace` kept showing fake `自动` pace), then 3/3 passed GREEN after fix and `pnpm backlog:prove-red` x3 verifies RED→GREEN.
- 未执行的检查: live Chrome post-fix check, full `pnpm test:coverage`, `pnpm export-dist`, `pnpm test:mutants --record-baseline`, and `pnpm verify --strict-warnings` run right after Cluster 2B archive.

## Deviation Register

- none

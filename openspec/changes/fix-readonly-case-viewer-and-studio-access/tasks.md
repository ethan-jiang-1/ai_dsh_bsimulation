# Tasks

## 1. Read-Only Viewer Studio Access, Doc Preview, Split-Pane Deduplication, & Markdown

- [x] 1.1 Add RED regression tests in `tests/contracts/cockpit-client.spec.mjs` (`BUG-549`, `BUG-556`, `BUG-562`), `tests/contracts/cockpit-cases-client.spec.mjs` (`BUG-548`), and `tests/contracts/cockpit-expert-onboarding.spec.mjs` (`BUG-566`, `BUG-570`).
- [x] 1.2 Implement fixes in `dictionaries-{zh,en}-intake.mjs`, `helpers.mjs`, `dsh-primitives.mjs`, `enhancements.mjs`, `registration.mjs`, and `surfaces/{actions,ambient,brief,cases,cockpit-hub,decision-studio,doc-actions}.mjs`, keeping every module under 400 lines, and rebuild `packages/bizsim-pack/client/client.js`.
- [x] 1.3 Update `checks/test/suite-census.json` and verify all client contract suites, `pnpm test:client:whole`, `pnpm verify:fast`, and `pnpm openspec:check`.

## 2. Sighting

- [x] 2.1 Real entry: Blank viewer accesses `DecisionView` via `CaseProgressDock` / `Brief` -> `CockpitHub` without hiding dock; `not_ready` blank viewer hides `brief.askInChat`; `CaseDetailPane` opens case + doc when `sidebarRight.mounted` is null; `CaseDocActions` reports `copyFailed` on 400/500 refusals & focuses existing split-pane `BizSim` tab; `DshMarkdown` forwards valid bilingual `MarkdownLabels` + `className`.
- [x] 2.2 Falsifier: Reversing each bug's hunk via `pnpm backlog:prove-red` drives its regression test RED and restoring returns GREEN.

## Delivery Record

- 外部行为: Read-only blank case viewers reach `DecisionView` / What-If in one click without exposing `brief.askInChat` on `not_ready` cases; `Cases` preview evidence buttons open the case session and document when `sidebarRight` is unmounted; `CaseDocActions` reports `copyFailed` rather than copying 3-line stubs on `/bizsim/final` refusals and resolves innermost `/runs/` paths; split-pane navigation focuses the existing `BizSim` Cockpit tab with unique per-mount ARIA IDs; `DshMarkdown` passes complete bilingual `MarkdownLabels` and retains container `className`.
- 影响面: `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: client UI visibility, DSH slot routing, clipboard/path containment, and host Markdown primitive contract drift
- 选层理由: Client contract suites (`cockpit-client`, `cockpit-cases-client`, `cockpit-expert-onboarding`) exercise React component trees and real `dsh-primitives`/`CaseDocActions`/`Cases`/`CockpitHub` wiring (`R-046`), paired with 66-plugin `dsh-whole-client.vitest.ts`.
- 台阶: 2
- 实际跑了什么: `pnpm build:client`, 8 contract suites (`cockpit-client`, `cockpit-cases-client`, `cockpit-expert-onboarding`, `cockpit-shell`, `cockpit-documents`, `client-modules`, `dsh-client-contracts`, `defensive-coverage` — 142/142 pass), `pnpm test:client:whole` (3/3 pass), `pnpm test:census`, `pnpm verify:fast`, `pnpm openspec:check`.
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`
- 先红检查: Before fixes, `BUG-548` threw `sidebarRight: no session surface is mounted`; `BUG-549` missed `ambient.openStudio`; `BUG-562` failed on missing blank guard; `BUG-566` returned wrong `runRoot` `<home>/runs/proj-a`; `BUG-570` called `openTab` without `focus`; `BUG-556` missed `md.code.*` keys and `className`.
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:page`, `pnpm test:mutants` (deferred to final 26-bug settlement)

## Deviation Register

- none: all 6 client bugs fixed and verified against real DSH host primitive/controller contracts without modifying `vendor/dsh/`.

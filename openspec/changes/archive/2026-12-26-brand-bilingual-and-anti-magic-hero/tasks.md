# Tasks

## 1. Native brand and route preview

- [x] 1.1 Run `tests/contracts/cockpit-client.spec.ts` red on Chinese brand, missing guide and duplicate route; retain English, disposal and five-stage assertions.
- [x] 1.2 Localize sidebar name, keep headline, workspace and pace, merge route into one subtitle. Update `docs/architecture/cockpit-copy.md` and rerun brand and dictionary checks.

## 2. Quickstart and read-only navigation

- [x] 2.1 Prove the third card submitted in `tests/contracts/cockpit-intake-concierge.spec.ts` using a failing zero-submit assertion. Cover blocked input, no cases, unchanged idea, attachment and folder behavior.
- [x] 2.2 Register the footer, text link, startup fallback and keyed panel together. Replace live submission with direct result navigation. Test unread, unknown, existing cases, repeated opens, missing services and cleanup in the same suite.
- [x] 2.3 Implement bilingual four-step guide and static result, update cockpit documentation and verify 44,808 yuan, 151/272 cups and caveats in client assertions. No unsupported controls.
- [x] 2.4 Add round trips to `tests/contracts/dsh-whole-client-assembly.vitest.ts` and run `pnpm build:pack` and `pnpm test:client:whole`; verify session, draft, attachments, lock, focus and no new turns or cases.

## 3. Sighting

- [x] 3.1 Real entry: run `pnpm test:page:dsh` plus isolated first visit, keyboard return, cold start and populated history. Compare both themes and locales at 390×820 and 1280×800 against IA-1. Record screenshots, session context, logs and absence of preview writes.
- [x] 3.2 Falsifier: restore the submit call temporarily; verify the zero-submit test fails, undo and rerun green. Reconcile spec trace and run `pnpm test`, `pnpm verify` and independent review before closing only this first change.

## Delivery Record

- 外部行为: Expanded sidebar brand renders `商业推演 · BizSim` / `BizSim`, single route-preview subtitle replaces duplicate roadmap row, three Quickstart cards stay intact with Card 3 opening a direct read-only sample result (zero live submission), persistent `sidebar.footer.action` sits above Settings with unread zero-case dot, cold-start fallback text link stays visible at `<=1023px` without sessions, and the four-step keyboard-navigable read-only guide panel (`bizsim-guide`) preserves draft text and attachments with IME/modal-safe `Escape` return.
- 影响面: `openspec/changes/brand-bilingual-and-anti-magic-hero/specs/cockpit/ui/spec.md`, `packages/bizsim-pack/src/client/registration.tsx`, `packages/bizsim-pack/src/client/contract/brand.tsx`, `packages/bizsim-pack/src/client/contract/helpers.tsx`, `packages/bizsim-pack/src/client/contract/enhancements.tsx`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`, `packages/bizsim-pack/src/client/contract/surface.css`, `packages/bizsim-pack/src/client/intake/quickstart.tsx`, `packages/bizsim-pack/src/client/intake/guide.tsx`, `packages/bizsim-pack/src/client/README.md`, `docs/architecture/cockpit-copy.md`, `docs/reference/extension-catalog.generated.md`, `checks/mutants/baseline.json`, `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/cockpit-intake-concierge.spec.ts`, `tests/contracts/dsh-plugin-lifecycle.spec.ts`, `tests/contracts/dsh-whole-client-assembly.vitest.ts`, `tests/contracts/stage-spine.spec.ts`, `tests/helpers/whole-client-harness.ts`
- 验收面: L0 + L1 + L2
- 证据等级: deterministic test
- 失败类: Unintended sample submission, Escape racing host modals or IME composition, cold-start hidden-sidebar entry loss, draft/attachment drop across panel navigation, and stale catalog/mutation baseline.
- 选层理由: Client contract specs observe submission, arithmetic, dot matrix, and failure states; assembled DSH whole-client tests verify real panel switching, draft/attachment identity, cold start, and focus return; real Chrome/DSH probes verify layout, themes, viewports, and zero `runs/` mutations; full `verify` proves pack build, tarball artifact, and clean-profile install.
- 台阶: brand+route → card3 read-only → guide panel+footer+cold-start → whole-client round-trip → real DSH sighting → falsifier → independent review → mutant baseline+full test+archive
- 实际跑了什么: `pnpm build:pack`, `pnpm catalog:gen`, `pnpm test` (375/375 files, 3559/3559 cases PASS), `pnpm test:client:whole` (6/6 files, 48/48 cases PASS), `pnpm test:mutants --record-baseline` (80/80 killed), `pnpm verify` (32/32 gates PASS incl. `pack-artifact`, `pack-install`), `pnpm test:page` (`dom-replay` PASS), `pnpm test:page:dsh` (PASS), isolated real-DSH IA-1 sighting (zh/en, light/dark, 1280×800 & 390×820 PASS, zero console/SSE/boot errors, `runs/` unchanged), falsifier RED→GREEN, independent code review (`subagent:73ac6dc4-aac2-4e8d-9cf5-923bf091963a`, `PASS_WITH_NOTES`, all Medium/Low items resolved).
- 证据坐标: commits `439d25a0` & `6eed4758`, `runtime/logs/ia1-red.log`, `runtime/logs/ia1-falsifier-red.log`, `runtime/logs/ia1-falsifier-green.log`, `runtime/reports/e2e/page-evidence.json`, `runtime/e2e/dom/report.json`, `runtime/e2e/ia1-sighting/report.json`, `runtime/reports/verify/2026-12-26T02-30-23-569Z.json`
- 先红检查: `runtime/logs/ia1-red.log` captured English-only brand, two subtitle rows, and unexpected submit. Falsifier temporarily restored `props.inputActions?.submit?.()` on Card 3: `runtime/logs/ia1-falsifier-red.log` failed `submits=1 !== 0` (RC=1), reverted immediately, and `runtime/logs/ia1-falsifier-green.log` passed.
- 未执行的检查: Change 2 (`native-readonly-specimen-case`: AC4–AC5 validated specimen bundle, read-only projection, and interactive controls) and human release walkthrough L4/T-023.
- 删除项: Retired `runSampleDemo`, `intake.draft.sample`, and duplicate `hero.roadmap` row.

## Deviation Register

- Card-action and subtitle checks use `tests/contracts/cockpit-intake-concierge.spec.ts`, the existing owner of click and composer assertions. Brand, guide, dot matrix, and registration checks stay in `tests/contracts/cockpit-client.spec.ts`.
- Cold-start fallback `.bsim-guide-start` reveals at `max-width: 1023px` (matching DSH `SIDEBAR_AUTO_COLLAPSE = 1024`) to cover both hidden drawer (`<768px`) and auto-collapsed windows.
- `GuidePage` `Escape` handler yields to real `[role="dialog"][aria-modal="true"]:not([data-shortcut-modal="sidebar"])`, `[data-menu-popup]`, `[role="menu"]`, and events from inside `[data-shortcut-modal="sidebar"]`; whole-client IA-1 tests seed `ui-settings-general.welcomeNoticeVersion` from `vendor/dsh` `WELCOME_NOTICE_VERSION`.
- Independent review noted Card 3 unmounts when switching `main` panels, so focus restoration is asserted on the persistent sidebar footer trigger rather than detached Card 3.

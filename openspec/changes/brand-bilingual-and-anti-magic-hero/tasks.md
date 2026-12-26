# Tasks

## 1. Native brand and route preview

- [ ] 1.1 Run `tests/contracts/cockpit-client.spec.ts` red on Chinese brand, missing guide and duplicate route; retain English, disposal and five-stage assertions.
- [x] 1.2 Localize sidebar name, keep headline, workspace and pace, merge route into one subtitle. Update `docs/architecture/cockpit-copy.md` and rerun brand and dictionary checks.

## 2. Quickstart and read-only navigation

- [x] 2.1 Prove the third card submitted in `tests/contracts/cockpit-intake-concierge.spec.ts` using a failing zero-submit assertion. Cover blocked input, no cases, unchanged idea, attachment and folder behavior.
- [ ] 2.2 Register the footer, text link, startup fallback and keyed panel together. Replace live submission with direct result navigation. Test unread, unknown, existing cases, repeated opens, missing services and cleanup in the same suite.
- [ ] 2.3 Implement bilingual four-step guide and static result, update cockpit documentation and verify 44,808 yuan, 151/272 cups and caveats in client assertions. No unsupported controls.
- [ ] 2.4 Add round trips to `tests/contracts/dsh-whole-client-assembly.vitest.ts` and run `pnpm build:pack` and `pnpm test:client:whole`; verify session, draft, attachments, lock, focus and no new turns or cases.

## 3. Sighting

- [ ] 3.1 Real entry: run `pnpm test:page:dsh` plus isolated first visit, keyboard return, cold start and populated history. Compare both themes and locales at 390×820 and 1280×800 against IA-1. Record screenshots, session context, logs and absence of preview writes.
- [ ] 3.2 Falsifier: restore the submit call temporarily; verify the zero-submit test fails, undo and rerun green. Reconcile spec trace and run `pnpm test`, `pnpm verify` and independent review before closing only this first change.

## Delivery Record

- 外部行为: Proposed read-only first visit; not shipped.
- 影响面: `openspec/changes/brand-bilingual-and-anti-magic-hero/specs/cockpit/ui/spec.md` (proposal only; planned client scope: `packages/bizsim-pack/src/client/registration.tsx`, `packages/bizsim-pack/src/client/intake/quickstart.tsx`)
- 验收面: none
- 证据等级: accepted-contract consistency
- 失败类: Unintended submission, browser navigation and draft loss.
- 选层理由: Client action tests observe submission; only assembled navigation sees draft lifetime and browser checks see overlap.
- 台阶: n/a (planning only)
- 实际跑了什么: Capability discovery, rejected-route review and strict delta validation only; no implementation checks.
- 证据坐标: `openspec validate brand-bilingual-and-anti-magic-hero --strict` (proposal, not product evidence).
- 先红检查: `runtime/logs/ia1-red.log` captured English-only brand, two subtitle rows and one unexpected submission. `pnpm exec vitest run tests/contracts/cockpit-{client,intake-concierge}.spec.ts tests/contracts/stage-spine.spec.ts` passed after the card action change (`runtime/logs/ia1-preview-green.log`); this does not prove panel wiring.
- 未执行的检查: pnpm build:pack, pnpm test:client:whole, pnpm test:page:dsh, isolated GUI, pnpm test, pnpm verify.
- 删除项: No product deletions yet; live demo submit and duplicate route row are scheduled for removal.

## Deviation Register

- Card-action and subtitle checks use `tests/contracts/cockpit-intake-concierge.spec.ts`, the existing owner of the actual click and composer assertions. Brand and registration checks stay in `tests/contracts/cockpit-client.spec.ts`.

# Tasks

## 1. Empty composer placeholder fix

- [x] 1.1 Add failing RED regression test in `tests/contracts/cockpit-intake-concierge.spec.ts` (`BUG-1202: blank Lead registers conversation.input.placeholder and idea card guides via placeholder without calling setDraft`) using only pre-fix exported symbols
- [x] 1.2 Add `composerPlaceholderModeBySession` + `selectBlankLeadPlaceholder` in `packages/bizsim-pack/src/client/contract/intake-actions.tsx`, export `ComposerPlaceholder` and switch idea card to toggle placeholder mode in `packages/bizsim-pack/src/client/intake/quickstart.tsx`, register `conversation.input.placeholder` in `packages/bizsim-pack/src/client/registration.tsx`, add `.bsim-v7-card--active` in `surface.css`, and update bilingual keys in `dictionaries-{zh,en}-intake.ts`
- [x] 1.3 Update `tests/contracts/cockpit-client.spec.ts` and `tests/contracts/cockpit-expert-onboarding.spec.ts`, and add jsdom test in `tests/contracts/dsh-whole-client-intake-expert.vitest.ts`

## 2. Sighting & Closeout

- [x] 2.1 Build pack, run targeted contract suites + `pnpm test:client:whole` + `pnpm openspec:check` + `pnpm verify:fast`
- [x] 2.2 Record fix-only reverse patch (`pnpm backlog:reverse-patch BUG-1202-composer-prefill-not-empty --write`), move card to `已落修`, and verify RED→GREEN via `pnpm backlog:prove-red BUG-1202-composer-prefill-not-empty`
- [x] 2.3 Bind review digest, run independent reviewer subagent, pass `pnpm verify:closeout` + `pnpm test:client:whole`, archive change + close `BUG-1202-composer-prefill-not-empty`, and update `docs/reference/spec-trace.md`

## Delivery Record

- 外部行为: 空白 Lead 会话通过 DSH 原生 `conversation.input.placeholder` 槽位展示中英文非交互式占位提示（非 Lead/非空白/已绑案件/只读 viewer 返回 `null`），点击「只有一个商业想法」不再调用 `setDraft` 预填正文，改为切换占位提示并激活 `aria-pressed` 引导态。
- 影响面: `_backlog/bugs/BUG-1202-composer-prefill-not-empty.md`, `docs/reference/extension-catalog.generated.md`, `docs/reference/spec-trace.md`, `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/intake-actions.tsx`, `packages/bizsim-pack/src/client/contract/surface.css`, `packages/bizsim-pack/src/client/intake/quickstart.tsx`, `packages/bizsim-pack/src/client/registration.tsx`, `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/cockpit-expert-onboarding.spec.ts`, `tests/contracts/cockpit-intake-concierge.spec.ts`, `tests/contracts/dsh-whole-client-intake-expert.vitest.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: ui / host-slot-contract / draft-prefill
- 选层理由: Real `apply(ctx)` slot registration + `QuickstartDock` contract tests run deterministically in-process without browser flakiness; `dsh-whole-client-intake-expert.vitest.ts` adds real jsdom verification.
- 台阶: n/a
- 实际跑了什么: `pnpm build:pack`; `pnpm exec vitest run tests/contracts/cockpit-intake-concierge.spec.ts tests/contracts/cockpit-expert-onboarding.spec.ts tests/contracts/cockpit-client.spec.ts tests/contracts/dsh-client-contracts.spec.ts tests/contracts/cockpit-surface.spec.ts` (5/5, 108/108); `pnpm backlog:prove-red BUG-1202-composer-prefill-not-empty` (RED→GREEN); `pnpm catalog:gen` + `extension-catalog.spec.ts` (4/4); `pnpm verify:closeout -- --base de0ac49f` (PASS: `verify --strict-warnings` 32/32, `test:spec` 193/193 / 1958, `test:e2e` 77/77 / 712, `test:checks` 124/124 / 1063, `test:client:whole` 7/7 / 58, `test:page` PASS)
- 证据坐标: `tests/contracts/cockpit-intake-concierge.spec.ts` :: `BUG-1202: blank Lead registers conversation.input.placeholder and idea card guides via placeholder without calling setDraft` + `tests/contracts/dsh-whole-client-intake-expert.vitest.ts` + reviewer `subagent:6f41d924-51db-4332-8ba2-90f022f245ad` (`VERDICT: APPROVED`)
- 先红检查: `pnpm exec vitest run --config vitest.config.ts -t "BUG-1202: blank Lead registers conversation.input.placeholder and idea card guides via placeholder without calling setDraft" tests/contracts/cockpit-intake-concierge.spec.ts` -> `AssertionError: apply() must register conversation.input.placeholder` (1 failed, 21 skipped)
- 未执行的检查: `test:page:dsh`, full `pnpm test:mutants` baseline, live browser reload check
- 删除项: 删除空白推演框预填词条 `intake.draft.noDoc` 及未引用词条 `quickstart.prompt.{expansion,pricing,channel}`（中英文同步删除），并删除 `quickstart.tsx` 第二张卡对 `inputActions.setDraft` 的预填调用
- 归属文件: `_backlog/bugs/BUG-1202-composer-prefill-not-empty.md`, `docs/reference/extension-catalog.generated.md`, `docs/reference/spec-trace.md`, `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/intake-actions.tsx`, `packages/bizsim-pack/src/client/contract/surface.css`, `packages/bizsim-pack/src/client/intake/quickstart.tsx`, `packages/bizsim-pack/src/client/registration.tsx`, `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/cockpit-expert-onboarding.spec.ts`, `tests/contracts/cockpit-intake-concierge.spec.ts`, `tests/contracts/dsh-whole-client-intake-expert.vitest.ts`

## Deviation Register

- none: all edits stay within the blank-Lead placeholder intake contract without touching `vendor/dsh/` or active-case draft CTAs.

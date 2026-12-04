# Proposal: fix-cockpit-composer-and-intake-ui

## Why

Seven client defects in BizSim's composer bar, blank-session hero, Quickstart dock, folder intake helper, Settings entry/menu, and `/pace` slash command broke `cockpit/ui` invariants:
1. `BizSimHeroMark` rendered the Lead-only `hero.subtitle` even when fresh-install sessions start on DSH's `default` preset, while `QuickstartDock` hid the `dsh-default-workspace` recovery alert when `!isLead` (`BUG-448`).
2. `InputBar`'s left toolbar holding `conversation.input.left` overflowed and overlapped DSH permission controls at `390px` (`BUG-433`).
3. `SettingsEntry`'s `.bsim-pace-menu` hardcoded `left: 0`, clipping past the right edge of `390px` viewports (`BUG-434`).
4. `settingsEntryLabel` displayed `"Custom"` prematurely when `custom` was selected without non-empty `pace_text` and never persisted (`BUG-460`).
5. `/pace` omitted `session.cwd` fallback in `onSelect` and bypassed `isDshDefaultWorkspacePath` validation (`BUG-470`).
6. `importFolderForSession` invoked `uiWorkspace.pickDirectory()` when `workspace` was empty (`BUG-471`).
7. `insertReferenceIntoComposer` fell back to `setDraft(refLine)` when `insertText` returned `false`, wiping user prompts (`BUG-472`).

## 可观察断言

- 入口: DSH Web GUI blank composer (`conversation.hero.brand.mark`, `conversation.input.dock`, `conversation.input.left`, `/pace`)
- 看到: Hero subtitle tracks active Lead preset while `QuickstartDock` keeps `dsh-default-workspace` recovery visible; composer toolbar wraps cleanly without overflow and `.bsim-pace-menu` stays in viewport; `settingsEntryLabel` never shows unsaved empty custom; `/pace` honors `session.cwd` and rejects `default-workspace`; empty workspace blocks `pickDirectory` and `insertText === false` preserves user drafts.
- 反例: reverting any of the seven fixes fails the corresponding test in `tests/contracts/cockpit-{intake-concierge,shell,settings-client}.spec.mjs`.

## What Changes

- Track active blank-session Lead preset cleanly between `QuickstartDock` and `BizSimHeroMark` while keeping `dsh-default-workspace` recovery banner visible on non-Lead fresh installs (`helpers.mjs`, `registration.mjs`, `surfaces/quickstart.mjs`, `surfaces/intake-actions.mjs`).
- Enable flex wrapping and narrow max-width bounds on `[data-composer-card]` toolbar containers and flip `.bsim-pace-menu` to `bsim-pace-menu--end` when near the right viewport edge (`shell.mjs`, `surfaces/settings.mjs`).
- Expose `persisted` in `settingsSnapshot` (`settings.mjs`) and guard `settingsEntryLabel` against empty unpersisted `custom` pace (`surfaces/settings.mjs`).
- Align `/pace` `onSelect` with `session.cwd` fallback and `isDshDefaultWorkspacePath` refusal (`enhancements.mjs`).
- Block empty/whitespace `workspace` before `pickDirectory()` and forbid destructive `setDraft` overwrite when `insertText` returns `false` (`surfaces/intake-actions.mjs`).
- Rebuild `packages/bizsim-pack/client/client.js` and add permanent regressions in `tests/contracts/cockpit-{intake-concierge,shell,settings-client,client}.spec.mjs`.
- 明确不做：不修改 `vendor/dsh/`、`packages/bizsim-pack/cordis.patch.yml` 的默认 preset 策略，也不改变后端路由逻辑。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/client/client.js`
- Compatibility: standalone unit calls `BizSimHeroMark({ t, size })` preserve subtitle output; distributed client bundle rebuilt and whole-client vitest + Chrome DOM replay pass.
- Acceptance: `cockpit-intake-concierge.spec.mjs`, `cockpit-shell.spec.mjs`, `cockpit-settings-client.spec.mjs`, `cockpit-client.spec.mjs`, `cockpit-surface.spec.mjs`, `cockpit-expert-onboarding.spec.mjs`, `cockpit-async-interleaving.spec.mjs`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-448-fresh-install-default-preset-hero-mismatch`
- change_count: 1
- this_change: none
- carried_issues: `BUG-433-narrow-composer-toolbar-overlap`, `BUG-434-pace-menu-overflows-narrow-viewport`, `BUG-460-settings-entry-claims-unsaved-empty-custom-pace`, `BUG-470-slash-pace-drops-session-cwd-and-allows-default-workspace`, `BUG-471-import-folder-opens-picker-on-empty-workspace`, `BUG-472-import-folder-setdraft-fallback-wipes-composer-draft`
- why_this_many: All seven bugs govern composer bar controls, blank-session Hero/Quickstart coordination, and run-settings/intake entry guards under `cockpit/ui` and rebuild one shared `client.js` bundle.
- not_split_because: One client build artifact (`packages/bizsim-pack/client/client.js`) and one composer/intake interaction plane.
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/`
- seam: ui
- bounded question: Do composer controls, blank-session hero/quickstart chrome, `/pace`, and intake actions enforce host preset, workspace, draft-preservation, and narrow-viewport contracts uniformly?
- adjacent contracts: `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/host/default-workspace.mjs`
- evidence seam: `tests/contracts/cockpit-*.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`
- not in scope: Studio What-If sliders/tornado charts, Cases hub rows, ExpertToolCard icons
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/`
- discovery entry: DSH Web composer (`conversation.hero.brand.mark`, `conversation.input.*`, `/pace`)
- earliest capture layer: `tests/contracts/cockpit-*.spec.mjs`

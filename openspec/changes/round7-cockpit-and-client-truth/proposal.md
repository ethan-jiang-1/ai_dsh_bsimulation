# Proposal: round7-cockpit-and-client-truth

## Why

Round 7 bug hunting (`BUG-1103..BUG-1113`) identified 11 verified P1 defects in cockpit routes, client store terminal codes, settings locale sync, viewer-lock trailing-slash matching, tornado chart zero-effect SVG width, studio basis cap/array validation, cases corrupt-artifact surfacing, validation unreadable state, what-if strict numeric/subnormal bounds, and UI edge formatting.

## 可观察断言

- 入口: cockpit HTTP routes (`/bizsim/cases/new`, `/bizsim/run-settings`, `/bizsim/intake/import`), `buildStudioDetail`, `readCases`, `buildProjection`, and client UI/contract helpers.
- 看到: write routes redact raw errno/host paths, terminal error codes clear stale state, `syncSettingsLocale` keeps unsaved drafts, trailing slashes resolve the right workspace, charts/cards avoid `NaN`, and corrupt/unreadable artifacts never disguise as empty/missing.
- 反例: reverting any single bug's fix turns its paired test in `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` red.

## What Changes

- Redact raw fs errno and absolute host paths on cockpit write routes (`BUG-1103`).
- Add `run-set-as-workspace`, `invalid-run`, and `projection-unreadable` to `TERMINAL_FAILURE_CODES` (`BUG-1104`).
- Preserve unsaved `current.settings` draft in `syncSettingsLocale` (`BUG-1105`).
- Normalize trailing slashes in `resolveTargetWorkspace` and `resumePendingCaseInChat` (`BUG-1106`).
- Guard `0/0 = NaN` in `SensitivityTornado` (`BUG-1107`).
- Report non-array `basis.items` and `sources.sources` errors in `studio.ts` (`BUG-1108`).
- Retain referenced Basis metadata beyond `CAPS.basis = 60` (`BUG-1109`).
- Surface corrupt `basis/basis.json` and `panel/verdicts/*.json` errors in `readCases` (`BUG-1110`).
- Report `reliability.validation.state === 'unreadable'` on unreadable/oversized `VALIDATE.md` (`BUG-1111`).
- Use `parseStrictNumeric` and guard subnormal `Number.MIN_VALUE` in `what-if-calc.ts` (`BUG-1112`).
- Fix `askOptions` `recommended: 0` fallback, null verdict neutral tag, `elapsedLabel` `Number.isFinite` guard, and `readBasis` empty-string fallback (`BUG-1113`).
- 明确不做：不修改 `vendor/dsh/`，不改变 CSS/布局结构。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/{routes,studio,cases,projection}.ts`, `packages/bizsim-pack/src/client/contract/{store,settings,viewer-lock,what-if-calc,format}.ts`, `packages/bizsim-pack/src/client/decision/charts.tsx`, `packages/bizsim-pack/src/client/process/process.tsx`, `packages/bizsim-pack/src/client/expert/tool-views.tsx`.
- Compatibility: strictly fail-closed on malformed/unreadable inputs; preserves healthy workspace/case rendering.
- Acceptance: `tests/lib/cockpit/round7-cockpit-and-client.spec.ts`, `pnpm build:pack`, `pnpm typecheck`, `pnpm test:bilingual`, `pnpm test:client:whole`, `pnpm verify:fast`, and per-card `prove-red`.

## Decomposition

- source_issue: `BUG-1103-write-routes-leak-raw-errno-and-host-paths`
- change_count: 1
- this_change: none
- carried_issues: `BUG-1104-store-terminal-failure-codes-omit-route-codes`, `BUG-1105-settings-locale-sync-wipes-unsaved-draft`, `BUG-1106-viewer-lock-trailing-slash-picks-wrong-workspace`, `BUG-1107-charts-tornado-zero-effect-renders-nan-svg-width`, `BUG-1108-studio-non-array-basis-and-sources-silently-empty`, `BUG-1109-studio-basis-cap-60-drops-unit-and-label-for-what-if`, `BUG-1110-cases-silently-drops-non-decision-artifact-errors`, `BUG-1111-projection-validation-reports-missing-on-unreadable-artifact`, `BUG-1112-what-if-calc-coercion-and-subnormal-nan-bounds`, `BUG-1113-ui-edge-defects-ask-rec-zero-pev-null-tag-nan-elapsed`
- why_this_many: All 11 cards own the cockpit/client truth plane with zero file overlap against Changes 1–3.
- not_split_because: One cohesive cockpit/client test suite covers all 11 bugs with minimal overhead.
- landing_order: 4 of 4 in Round 7 bug-fix wave.

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/` and `packages/bizsim-pack/src/client/`
- seam: ui
- bounded question: Do cockpit read/write routes, studio/projection/cases readers, and client contract/rendering helpers fail closed without leaking errno or producing `NaN`/stale state?
- adjacent contracts: `cockpit/projection`, `cockpit/ui`
- evidence seam: `tests/lib/cockpit/round7-cockpit-and-client.spec.ts`
- not in scope: `vendor/dsh/`, `scripts/bsim/`, `src/lib/`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/round7-cockpit-and-client-truth/`
- discovery entry: `_backlog/bugs/BUG-1103..1113`
- earliest capture layer: in-process cockpit/client unit & SSR specs

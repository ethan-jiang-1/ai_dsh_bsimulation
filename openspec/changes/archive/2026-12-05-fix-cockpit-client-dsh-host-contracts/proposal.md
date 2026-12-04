# Proposal: fix-cockpit-client-dsh-host-contracts

## Why

Two cockpit client integration bugs (`BUG-546`, `BUG-547`) broke real DSH host interoperability despite unit mocks passing:
- `BUG-546`: `openCasesHub` (`registration.mjs`) and `/bizsim cases` (`enhancements.mjs`) checked and called `layout.openMainPanel(CASES_ID)`, whereas real `vendor/dsh` `LayoutController` only implements `selectPanel(panelId)` (so Quickstart sample brief, header chip "Open all cases", and `/bizsim cases` silently did nothing in live DSH Web).
- `BUG-547`: `ExpertToolCard` (`surfaces/tool-views.mjs`) passed bare case-relative paths (e.g. `basis/BASIS.md`) directly to `props.openFile(artifactRel)`, which DSH `ui-chat` resolves against workspace `session.cwd` rather than the case run directory, returning `workspace-file/not-found`.

## 可观察断言

- 入口: Cockpit UI Quickstart dock CTA, `SessionHeaderChip`, `/bizsim cases` slash command, and `ExpertToolCard` "Open artifact" button inside Live Expert Room
- 看到: Clicking Quickstart/header/slash `Cases` invokes `layout.selectPanel('dsh-bizsim-cases')` to open `Cases`; clicking "Open artifact" on `ExpertToolCard` resolves against the session's cached `run.path` via `openDocument` or `<runPath>/<artifactRel>` even when `session.cwd` is the parent workspace root.
- 反例: Reverting `selectPanel` calls in `registration.mjs`/`enhancements.mjs` or `openExpertArtifact` run-path resolution in `tool-views.mjs` fails the corresponding permanent regressions in `tests/contracts/cockpit-client.spec.mjs` and `tests/contracts/cockpit-expert-onboarding.spec.mjs` RED.

## What Changes

- Replace non-existent `layout.openMainPanel` with real DSH `layout.selectPanel(CASES_ID)` in `packages/bizsim-pack/src/client/registration.mjs` and `packages/bizsim-pack/src/client/enhancements.mjs`, and update legacy mocks in `tests/contracts/cockpit-client.spec.mjs` to `selectPanel`.
- Update `ExpertToolCard` and `registerExpertToolViews` (`packages/bizsim-pack/src/client/surfaces/tool-views.mjs` and `registration.mjs`) to resolve `run.path` from `props.runPath`, `getCachedProjection(sessionId)`, or `store`, preferring `openDocument(sessionId, runPath, artifactRel)` and falling back to `openFile(runPath + '/' + artifactRel)` cleanly without introducing literal `runs/` paths (`R-037`).
- Rebuild `packages/bizsim-pack/client/client.js` via `pnpm build:client`, add permanent regression tests in `cockpit-client.spec.mjs` and `cockpit-expert-onboarding.spec.mjs`, and update `checks/test/suite-census.json`.
- 明确不做：Does not edit `vendor/dsh`, add browser E2E to `pnpm test` (`R-046`), or embed literal `runs/` scanning/path logic in the client (`R-037`).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files:
  - `packages/bizsim-pack/src/client/registration.mjs`
  - `packages/bizsim-pack/src/client/enhancements.mjs`
  - `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`
  - `packages/bizsim-pack/client/client.js`
  - `tests/contracts/cockpit-client.spec.mjs`
  - `tests/contracts/cockpit-expert-onboarding.spec.mjs`
  - `checks/test/suite-census.json`
- Compatibility: Strict DSH `LayoutController.selectPanel` and `openCaseDocument`/`openFile` host API alignment; preserves unit compatibility when no cached `runPath` is present.
- Acceptance: `cockpit-client.spec.mjs`, `cockpit-expert-onboarding.spec.mjs`, `defensive-coverage.spec.mjs`, `pnpm test:client:whole`, `pnpm verify:fast`, and `pnpm backlog:prove-red` x2.

## Decomposition

- source_issue: `BUG-546-client-open-cases-calls-missing-open-main-panel`
- change_count: 1
- this_change: none
- carried_issues: `BUG-547-expert-tool-card-open-artifact-wrong-cwd-path`
- why_this_many: Both cards repair client-to-DSH host interface mismatches (`LayoutController.selectPanel` and `openCaseDocument`/`openFile` address resolution) in `src/client/` compiled into the single `client/client.js` bundle.
- not_split_because: Both ship inside the single compiled client bundle (`packages/bizsim-pack/client/client.js`) and share `packages/bizsim-pack/src/client/registration.mjs` plus the client contract/whole-client test rung.
- landing_order: Single cluster landing (`BUG-546`, `BUG-547`).

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/` (`registration.mjs`, `enhancements.mjs`, `surfaces/tool-views.mjs`) -> `packages/bizsim-pack/client/client.js`
- seam: ui
- bounded question: Do client UI actions (`openCasesHub`, `/bizsim cases`, `ExpertToolCard`) invoke exact real DSH host layout and workspace-file contracts?
- adjacent contracts: `openspec/specs/cockpit/ui/spec.md`, `vendor/dsh/packages/client/ui-layout/src/client/service.ts`, `vendor/dsh/packages/client/ui-chat/src/client/apply.ts`
- evidence seam: `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `pnpm test:client:whole` (`dsh-whole-client.vitest.ts`)
- not in scope: Modifying `vendor/dsh` packages or adding `runs/` literal path parsing in the browser client (`R-037`).
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/`
- discovery entry: `_backlog/bugs/BUG-546..547`
- earliest capture layer: `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, and `pnpm test:client:whole`

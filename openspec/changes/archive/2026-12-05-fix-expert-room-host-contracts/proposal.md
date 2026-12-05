# Proposal: fix-expert-room-host-contracts

## Why

Four Live Expert Room bugs (`BUG-551`, `BUG-552` P0, `BUG-554`, `BUG-567`) broke real DSH `tool.call.toolview` interoperability while unit mocks stayed green:
- `BUG-551`: `parseToolCallArgs` (`surfaces/tool-views.mjs`) returned DSH's `PartialArguments` instance as a plain object during `phase === 'start'`, leaving `args.description` and `args.prompt` undefined and hiding task descriptions/artifacts until `result`.
- `BUG-552` (P0): `ExpertToolCard` read only `useSessions(state => state.byId[childId]).running`, which DSH `SessionController` keeps `false` for unopened background subagents instead of reading `useSessionStatus` (`statuses.get(childId)?.running`), causing running expert cards to flip green immediately.
- `BUG-554`: `elapsedLabel` read non-existent `block.call.time` instead of DSH `ToolResultNode.callTime`, so elapsed duration never rendered in production.
- `BUG-567`: `cachedPanelistVerdict` used unanchored `.indexOf(lens)` matching (`ops` matching `options`/`loops`), `ExpertToolCard` hardcoded `'one-shot'` locking continuable `spawn` subagents read-only, and truncated `call: null` results rendered `tool.preparing` even on errors.

## 可观察断言

- 入口: Live Expert Room (`tool.call.toolview` `ExpertToolCard` for `analyst`, `critic`, `panelist`, `validator`) inside DSH conversation turns.
- 看到: During `start`, `PartialArguments` task description and artifact path render immediately; unopened running background subagents stay shimmering via `useSessionStatus`; `ToolResultNode.callTime` renders elapsed time; panelist verdicts match `panel/verdicts/<lens>.json` or word boundaries, subagent links preserve `continuable` mode, and `call: null` error results omit `tool.preparing`.
- 反例: Reverting any of the four hunks in `packages/bizsim-pack/src/client/surfaces/tool-views.mjs` fails its corresponding regression test in `tests/contracts/cockpit-expert-onboarding.spec.mjs` RED.

## What Changes

- Support DSH `PartialArguments` (`.text()` / `.value()` / `.keys()`) in `parseToolCallArgs` (`packages/bizsim-pack/src/client/surfaces/tool-views.mjs`) across `start` and `result`.
- Subscribe to `props.useSessionStatus` in `ExpertToolCard` (`surfaces/tool-views.mjs`) matching `vendor/dsh` `SubagentHeaderLineage` (`statuses.get(childId)?.running ?? childSession?.running`).
- Read `block.callTime` in `elapsedLabel` (`surfaces/tool-views.mjs`, preserving `block.call?.time` fallback).
- Match panelist cached verdicts by `panel/verdicts/<lens>.json` path first and word-boundary regex second, resolve child `mode` from `subagentCatalog` / `block.meta` / `childSession` defaulting to `'continuable'`, and suppress `tool.preparing` on `phase === 'result'` when `call` is truncated.
- Rebuild `packages/bizsim-pack/client/client.js`, add 4 permanent regression tests in `tests/contracts/cockpit-expert-onboarding.spec.mjs`, and update `checks/test/suite-census.json`.
- 明确不做：Does not edit `vendor/dsh/`, alter `presets/lead/preset.patch.yml`, or change non-expert DSH built-in tool cards.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `checks/test/suite-census.json`, `_backlog/bugs/BUG-551-expert-card-partial-args-during-start.md`, `_backlog/bugs/BUG-552-expert-card-running-status-flips-done-immediately.md`, `_backlog/bugs/BUG-554-expert-card-elapsed-reads-wrong-field-never-renders.md`, `_backlog/bugs/BUG-567-expert-card-verdict-substring-misattribution-and-readonly-lock.md`
- Compatibility: Preserves plain-object mock `args` and `block.call.time` compatibility while conforming strictly to real `vendor/dsh` `StartedToolCall`, `ToolResultNode`, `PartialArguments`, and `useSessionStatus` contracts.
- Acceptance: `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `pnpm test:client:whole`, `pnpm verify:fast`, and `pnpm backlog:prove-red` x4.

## Decomposition

- source_issue: `BUG-551-expert-card-partial-args-during-start`
- change_count: 1
- this_change: none
- carried_issues: `BUG-552-expert-card-running-status-flips-done-immediately`, `BUG-554-expert-card-elapsed-reads-wrong-field-never-renders`, `BUG-567-expert-card-verdict-substring-misattribution-and-readonly-lock`
- why_this_many: All four bugs violate the single Live Expert Room host contract (`cockpit/ui::Live Expert Room renders role-specific subagent tool views`) inside `surfaces/tool-views.mjs`.
- not_split_because: Every symptom lives in `ExpertToolCard` / `parseToolCallArgs` / `elapsedLabel` / `cachedPanelistVerdict` in `surfaces/tool-views.mjs` and ships in `client/client.js`.
- landing_order: Single cluster landing (`BUG-551`, `BUG-552`, `BUG-554`, `BUG-567`).

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`
- seam: ui
- bounded question: Does `ExpertToolCard` consume real DSH `PartialArguments`, `useSessionStatus`, `ToolResultNode.callTime`, `subagentCatalog` mode, and exact panelist attribution?
- adjacent contracts: `cockpit/ui::Live Expert Room renders role-specific subagent tool views`, `vendor/dsh/packages/util/values/src/partial-json.ts`, `vendor/dsh/packages/client/ui-conversation/src/client/contract/records.ts`
- evidence seam: `tests/contracts/cockpit-expert-onboarding.spec.mjs` + `pnpm test:client:whole`
- not in scope: `vendor/dsh` files, `surfaces/process.mjs`, `surfaces/charts.mjs`
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`
- discovery entry: `_backlog/bugs/BUG-551`, `BUG-552`, `BUG-554`, `BUG-567`
- earliest capture layer: `tests/contracts/cockpit-expert-onboarding.spec.mjs`

# Design: fix-expert-room-host-contracts

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-551 | `phase === 'start'` with DSH `PartialArguments` instance | `description`/`prompt` `undefined`; stuck on `tool.preparing` | `tests/contracts/cockpit-expert-onboarding.spec.mjs :: ExpertToolCard reads PartialArguments text fields during start phase without falling back to preparing` |
| BUG-552 | Background subagent returns `started subagent <id>` while still running | Flips `done` immediately because `sessions.byId[id].running === false` | `tests/contracts/cockpit-expert-onboarding.spec.mjs :: ExpertToolCard reads useSessionStatus running true for unopened background subagent even when sessions summary running is false` |
| BUG-554 | Completed `ToolResultNode` with `callTime` and `{ name, argsRaw }` | Elapsed time never renders because `block.call.time` does not exist | `tests/contracts/cockpit-expert-onboarding.spec.mjs :: ExpertToolCard renders elapsed duration from real ToolResultNode callTime` |
| BUG-567 | Prompt with `options` + `panel/verdicts/cfo.json`, `spawn` child click, or `call: null` | Misattributes `ops`, locks `one-shot`, renders `tool.preparing` on error | `tests/contracts/cockpit-expert-onboarding.spec.mjs :: ExpertToolCard attributes panelist verdict by artifact path and word boundary, uses continuable subagent mode, and omits preparing on truncated call null results` |

## Context

- Touched plane: deterministic software plane (`packages/bizsim-pack/src/client/surfaces/tool-views.mjs` -> `packages/bizsim-pack/client/client.js`).
- Checked rejected: `openspec/rejected/cockpit.md` (`R-037`..`R-046`). None prohibit aligning `ExpertToolCard` with real `vendor/dsh` `PartialArguments`, `useSessionStatus`, `ToolResultNode`, or `subagentCatalog` contracts.

## Goals / Non-Goals

- Read real `vendor/dsh` `PartialArguments` strings/values, `useSessionStatus` running state, `ToolResultNode.callTime`, and `subagentCatalog` mode without dropping compatibility with plain-object unit fixtures.
- Non-goal: altering `vendor/dsh/` or changing `presets/lead/preset.patch.yml`.

## Decisions

1. **BUG-551 (`parseToolCallArgs` + `readPartialArgs`)**: Detect `PartialArguments`-like objects (`typeof args.text === 'function' || typeof args.value === 'function'`) and materialize fields via `.keys()`, `.text(k)`, and `.value(k)` (falling back to `argsRaw` when empty), while preserving plain-object `call.args` for unit tests.
2. **BUG-552 (`useSessionStatus`)**: Subscribe `props.useSessionStatus` (Map `.get(childId)` with object fallback), prioritizing `childStatus.running` over `childSession.running` (matching `vendor/dsh` `SubagentHeaderLineage.tsx`), while keeping `block.isError` higher priority than `isRunning`.
3. **BUG-554 (`elapsedLabel`)**: Read `block.callTime` first (independent of `block.call`), retaining `block.call?.time` as fallback.
4. **BUG-567 (`cachedPanelistVerdict`, child `mode`, truncated `call: null`)**: Match `panel/verdicts/<lens>.json` first, then longest-first word-boundary regex on `description` then `prompt` (removing dead `store['process:' + key]`); read `subagentCatalog` mode with `'continuable'` default (matching `provider: spawn`); render `tool.preparing` only for `preparing` or non-error `start`.

## Alternatives

- Re-parsing `argsRaw` exclusively while ignoring `PartialArguments`: rejected because mid-stream `argsRaw` can be incomplete JSON while `PartialArguments.text()` decodes streaming fields.
- Promote to openspec/rejected/: no (bugs restoring DSH host contract fidelity)

## Risks / Trade-offs

- Low: `useSessionStatus` is optional in minimal test harnesses; guarded by `typeof props.useSessionStatus === 'function'`.

## Migration Plan

- none

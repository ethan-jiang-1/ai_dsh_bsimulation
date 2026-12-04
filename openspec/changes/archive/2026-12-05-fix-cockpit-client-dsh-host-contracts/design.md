# Design: fix-cockpit-client-dsh-host-contracts

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-546 | Quickstart brief CTA, `SessionHeaderChip`, or `/bizsim cases` in real DSH Web | Calls non-existent `layout.openMainPanel` and silently fails to switch to `Cases` | `tests/contracts/cockpit-client.spec.mjs :: openCasesHub and slash command bizsim cases call layout selectPanel instead of openMainPanel` |
| BUG-547 | Clicking "Open artifact" on `ExpertToolCard` under workspace `cwd` | Calls `openFile('basis/BASIS.md')` against workspace root instead of resolving to active case `run.path` | `tests/contracts/cockpit-expert-onboarding.spec.mjs :: ExpertToolCard resolves open artifact against cached runPath on workspace cwd` |

## Context

- Touched plane: deterministic software plane (`packages/bizsim-pack/src/client/**` -> `packages/bizsim-pack/client/client.js`).
- Checked rejected: `openspec/rejected/cockpit.md` (`R-037`..`R-046`). `R-037` forbids literal `runs/` path logic in client code and requires reading case locations from the shared projection store (`getCachedProjection` / `store`). `R-046` keeps `pnpm test` browser-free via in-process DSH runtimes.

## Goals / Non-Goals

- Align cockpit client host calls (`selectPanel`, `openDocument`/`openFile`) with real `vendor/dsh` `LayoutController` and `ui-chat` workspace address resolution while complying strictly with `R-037`.
- Non-goal: embedding `runs/` path string builders in `src/client/` or altering `vendor/dsh/`.

## Decisions

1. **BUG-546 (`registration.mjs`, `enhancements.mjs`)**: Call `layout.selectPanel(CASES_ID)` (the real `LayoutController.selectPanel` method) in both `openCasesHub()` and `/bizsim cases`, and migrate stale test mocks from `openMainPanel` to `selectPanel`.
2. **BUG-547 (`tool-views.mjs`, `registration.mjs`)**: Wire `openDocument` (`openCaseDocument`) into `registerExpertToolViews()` and resolve the active case `runPath` inside `ExpertToolCard` from `props.runPath`, `getCachedProjection(props.sessionId)?.data?.run?.path`, or `store[cwdKey(props, props.cwd)]?.data?.run?.path`. When `runPath` is known, prefer `openDocument(sessionId, runPath, artifactRel)` and fall back to `openFile(runPath + '/' + artifactRel)`, keeping `extractArtifactPath()` pure without literal `runs/` strings (`R-037`) and falling back to bare `artifactRel` only when no `runPath` is cached.

## Alternatives

- Parsing `runs/<slug>/` literally inside `extractArtifactPath()` in `tool-views.mjs`: rejected because it violates `R-037` (forbidding literal `runs/` path logic in client code) and relies on fragile prompt substrings rather than the authoritative host projection `run.path`.
- Keeping `openMainPanel` fallback alongside `selectPanel`: rejected because `vendor/dsh` has no `openMainPanel` anywhere and keeping dead branches violates repo defensive-branch rules.
- Promote to openspec/rejected/: no (bugs restoring fidelity to existing `vendor/dsh` host interfaces under `cockpit/ui` and `R-037`)

## Risks / Trade-offs

- Low: synchronous `cachedRunPathOf()` lookup incurs O(1) cache access with zero React hooks inside `ExpertToolCard` (safe for both component mounts and direct function calls in existing tests).

## Migration Plan

- none

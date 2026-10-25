# Design

## Context

`buildProjection(runDir)` returns `process: { level, steps[5], refusals, gates,
conditions }`. The bundle holds more: `logs/checks.md` (gate attempts and
advance records), `panel/verdicts/*.json` (three lenses with dissent),
`pev/a/iter-*` (PLAN/VALIDATE/DISPOSITION), `human/` (HITL), `state.json`, and
`deliverables/FINAL.md`. The surface change landed the shell, tokens, tags, and
relative time, so this change only adds data plus one tab.

## Goals / Non-Goals

- Goal: one bounded, read-only process document on the existing projection route.
- Goal: one tab that shows the actual path, friction, and scope.
- Non-goal: a second route, a graph library, model identity, or an answer path.

## Decisions

- **Lazy detail on the same route.** `?detail=process` returns the bounded
  document; without it the base projection is byte-compatible with today. The
  client keys a second store entry (`cwd + '#process'`) and fetches only while
  the tab is visible, on focus, and on manual refresh — never on the Brief's 2s
  poll.
- **A pure builder.** `buildProcessDetail(runDir, state)` reads known files only
  and returns `{ schema: 'bizsim-process/1', phases, gates, verdicts, pev, hitl,
  checks, scope, truncated, errors }`. Gate state comes from `runGates` +
  `phaseGates` (pure, no `logs/checks.md` writes).
- **Bounds.** 200 check records, 12 verdicts, 50 PEV directories, 1 MB per file;
  over the bound sets `truncated: true` and keeps going; a broken JSON becomes an
  `errors[]` row, never a 500.
- **Phase model.** The eight phases are `intake, framed, basis, simulated,
  reviewed, candidates, validated, closed`. State = done/current/pending/skipped/
  blocked/n/a from `state.phase` plus the run type; a finalize path shows
  candidates/validated as `skipped`, never `failed`; quick_review shows panel/PEV
  as `n/a`.
- **Credibility, not a green check.** Lenses keep their own verdicts (no
  average), PEV shows its minor findings, `simulated operator` is on the first
  screen, gaps use warn/neutral, and the gate shows result plus attempts.
- **Tab.** `bizsim-process`, order 42, chip `过程`/`Process`, guide `推演过程`,
  through `sidebarRightTabs`; body uses `CockpitShell` + `Section` + `Tag`; no
  new style system and no `ui-primitives` require edge (D57).

## Alternatives

- **A second `/bizsim/workflow` route.** Rejected: the cockpit's contract is one
  projection; a second route doubles the read path and the cache story.
- **Always include the detail in the base projection.** Rejected: the client
  polls every 2s; ~100 checks + verdicts would multiply every poll.
- **A DAG canvas (React Flow/Mermaid).** Rejected: the official workflow UI and
  the community Runbook both use a disclosure thread; a graph adds a dependency
  for one branch.
- **A conversation view instead of a tab.** Rejected: the card keeps the
  Decision view as the only conversation view; the process is a sidebar surface.
- **`ui-primitives` StateDot.** Rejected: no require edge in this bundle (D57);
  a token dot plus a word carries the same meaning.

## Risks / Trade-offs

- **Risk:** a large bundle slows the first open. **Mitigation:** bounds +
  truncation + lazy fetch; the base poll is untouched.
- **Trade-off:** the process data can lag the base projection by one fetch.
  Acceptable: it is read-only history, refreshed on focus.
- **Risk:** phase vocabulary drifts from `run-protocol`. **Mitigation:** the
  phase ids are read from `state.phase` and documented in one table in the card.

## Migration Plan

- No data migration; additive document, additive tab. Archive with the cockpit
  spec sync; `legacy-runs` fixtures keep the legacy state block.

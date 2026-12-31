# Design

## Context

- Plane: deterministic software plane (`packages/bizsim-pack/src/client/**`, `shared/methods/what-if-causal.ts`); no model-visible prompt change.
- Checked rejected: `R-037` (no case-file writes or browser scanning from the cockpit), `R-038` (no composer takeover or shadow modal), `R-042` (all UI strings in bilingual dictionaries; raw technical details not the main Process list), `R-046` (no live Chrome in `pnpm test`). No active route is reopened; `Supersedes` not needed.
- Current owners: `client/decision/what-if-causal-lab.tsx` has its own `formatCausalAmount`; `client/intake/guide-gates.tsx` has a second `formatMetricAmount`; `client/decision/dossier-sections.tsx` owns gate/studio error and compatibility banners; `client/cases/case-card.tsx` owns the unreadable card. `runCausalTornado` in `shared/methods/what-if-causal.ts` owns the sensitivity row.
- No vendor/dsh edit is required; existing DSH primitives and slots are reused.

## Goals / Non-Goals

- Goal: one truthful display contract for units, clean links, gate/studio errors, and compatibility/blocked guidance across Guide, Cases, Brief and Decision Studio.
- Goal: add a regression test at the lowest real seam for each visible contradiction; keep the real-page sighting.
- Non-goal: change `unitVocabularyError`, migrate old `EUR/seat/year` cases, add a GUI `block_disposition` write path, fix audit-probe target selection, or change first-run workspace selection.
- Non-goal: introduce a second state source or client-side file writes.

## Decisions

1. **One causal quantity formatter.** Move the formatting rules into `client/contract/format.ts` as `formatCausalQuantity(value, unit, lang, t)` and use it in both Guide and the What-If lab. It preserves the full currency unit (so `CNY/month` and `CNY/(customer*month)` are not reduced to `CNY`), keeps a ratio period suffix (`ratio/month` → `%/month`), and uses one number grouping rule. This replaces the two drifting local helpers.
2. **Tornado display derives the KPI unit.** Keep `CausalTornadoRow.unit` as the input unit and keep the persisted `computed.tornado` shape unchanged (the scenario gate compares it by exact JSON; older runs must stay valid). The renderer resolves the selected summary node from `tornado_config.summary_id` / the primary summary and formats `swing` with that node's unit. The same data then reads `130.1 万 CNY`, not `130052000.0%`.
3. **Gate error summary.** Add `gateErrorText(t, errors)` beside `gateFileNames`. It uses the existing file-list template when names exist and a new localized no-file key otherwise. Raw gate errors stay available in the existing title/detail surfaces; no empty `（）`.
4. **Studio validation errors.** The Brief renders `studio.partialError` as a localized summary and moves the raw parser text into an expandable `<details>` block (reusing the technical-detail label). This keeps `EUR/seat/year` diagnosable without putting `multiple slash-separated qualifiers` in the primary sentence.
5. **Guide clean link.** Build the clean target with the same explicit `format=clean` convention used by the dossier clean link. This is a display-link fix, not a new export.
6. **Unreadable-case hint.** Correct the artifact-error hint to match the existing disabled Open and error-only preview; do not enable a broken viewer for unreadable cases. This is copy truth, not new partial-read behavior.
7. **Compatibility/blocked guidance.** When recorded and installed versions are equal, use a same-version/behavior-fingerprint banner. A read-only recoverable compatibility banner explains that acceptance happens after continuing to an editable session; a blocked blocker names the CLI `block_disposition` path. No new buttons or write routes.
8. **No parallel ledger or state.** All changes are client display data and copy; the summary unit is derived from existing causal nodes at render time, not stored in state.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake | unchanged | unchanged | unchanged | unchanged | unchanged |
| ready / not_ready+HITL | unchanged | unit, gate/studio error, compatibility/blocked guidance truthful | causal swing uses summary unit | unchanged | unchanged |
| legacy / future / error | unreadable hint no longer promises open | gate/studio errors summarized; raw detail expandable | unchanged | unchanged | unchanged |
| read-only compatible drift | unchanged | explains acceptance requires editable continuation | same | unchanged | unchanged |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| DSH client primitives (`DshButton`, `DshDisclosureRow`, existing dictionary helper) | existing imports; no new package dependency | components still render under the same Guide/Cases/Brief tests |
| `conversation.view` / right-sidebar slots | no new slot or service; no `inject` change | no vendor edit; existing mount paths unchanged |
| SlotFactory `bizsim.studio.lab.host` | unchanged; Guide still renders the real causal lab | no new host service |

- [ ] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection
- [ ] Rapid double-click / race concurrency guarded (latest-wins / cancel token / timeout recovery)
- [ ] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap
- [ ] Keyboard Enter / Escape focus retention verified

## Alternatives

- Keep both local formatters and patch only the tornado unit: loses the compound-unit fix and repeats the same drift next time. Rejected.
- Enable Open for `case-malformed`: the sandbox experiment showed an empty locked viewer with no Brief, so this would create a worse dead end. Rejected; fix the copy.
- Add a GUI block-disposition form/button: would need a new write route and approval path; this change is display truth only. Rejected for this change.
- Add digest values to the projection for the same-version banner: unnecessary for the visible contract and would widen the payload; the same-version branch plus existing status is enough for this slice.
- Promote to openspec/rejected/: no (local display-truth fix; R-037 and R-042 already cover the boundary and no durable rejected route is added)

## Risks / Trade-offs

- The summary unit is derived from existing nodes; no persisted computed row or run-state shape changes, so older causal-v2 runs remain valid.
- Copy changes must be added to both dictionaries; dictionary-parity tests catch omissions.
- The `<details>` raw diagnostics remain accessible to a user who opens them, so auditability is preserved.
- No state or domain parser change, so migration risk is none.

## Migration Plan

none

# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-602 | DSH `0.2.2` `tool-subagent` returns short name (`analyst-1`) while `projectionsBySession` is cold or catalog entry is missing/`external` | `ExpertToolCard` ignores `useProjection('subagentCatalog')` and emits broken `dsh-resource://subagentchat/session/analyst-1` or `mode=external` URI | `tests/contracts/dsh-whole-client.vitest.ts` :: `ExpertToolCard resolves 0.2.2 short names via useProjection, hides inspect on unresolved short names or external mode, and preserves legacy UUID fallback` |
| BUG-603 | Blank Lead composer has both a narrative plan (`.pdf`/`.pptx`/`.docx`/`.md`/`.txt`) and a spreadsheet (`.xlsx`/`.csv`) attached | `QuickstartDock` overwrites `intake.cue.docReady` with false standalone-Excel warning | `tests/contracts/dsh-whole-client.vitest.ts` :: `QuickstartDock suppresses standalone Excel warning when a narrative plan document is attached alongside Excel` |
| BUG-606 | User enters blank Lead hero with a single external PDF/PPT file | Primary upload card opens folder-only OS dialog while `intake.singleHint` is unrendered dead copy | `tests/contracts/dsh-whole-client.vitest.ts` :: `QuickstartDock renders bilingual single-file PDF/PPT guidance alongside the multi-file folder card without jargon` |

## Context

- Plane: deterministic software plane (`packages/bizsim-pack/src/client/`).
- Checked rejected: `R-037`, `R-038`, `R-039`, `R-040`, `R-041`, `R-042`, `R-043` (`openspec/rejected/cockpit.md`). Confirmed zero fake DOM clicks (`R-042`), zero composer takeover (`R-038`), zero literal copy outside `dictionaries-{zh,en}*.mjs` (`R-042`), and zero `vendor/dsh` edits (`R-001`).

## Goals / Non-Goals

- Goals:
  - Resolve DSH `0.2.2` subagent short names through live `useProjection('subagentCatalog')` first and `projectionsBySession` second; never leak unresolved short names or `mode === 'external'` into `subagentChatAddress`.
  - Limit `excelWarn` strictly to standalone spreadsheet attachments without an accompanying narrative plan document or ready inbox.
  - Surface bilingual `intake.singleHint` visibly on the blank Lead intake strip and make Card 1's folder-picker behavior explicit in both locales.
- Non-Goals:
  - Do not add a synthetic DOM `.click()` on DSH's hidden `<input type="file">` (`R-042`).
  - Do not modify DSH `ui-conversation` or `ui-subagent` (`R-001`).

## Decisions

1. **Receipt kind discrimination (`tool-views.mjs`)**: `extractSubagentReceipt(block)` distinguishes direct IDs (`meta.subagentId`, `started background subagent job <id>`) from DSH `0.2.2` short names (`meta.name`, `started subagent <name>`). Resolution prefers `props.useProjection('subagentCatalog')` over `useSessions(state => state.projectionsBySession[sessionId]?.values?.subagentCatalog)`, refuses `entry.mode === 'external'`, and falls back to raw `childRef` only for legacy direct IDs, `state.byId`-confirmed IDs, or stateless non-hook renders.
2. **Narrative-aware Excel guard (`quickstart.mjs`)**: `hasExcelAttachment(attachments, draft, inboxReady)` returns `false` when `inboxReady` is true or when any attached file / draft filename matches `.(pdf|pptx|docx|md|markdown|txt)`.
3. **Bilingual single-file affordance (`quickstart.mjs`, `dictionaries-{zh,en}-intake.mjs`)**: Render `tr(t, 'intake.singleHint')` inside `.bsim-intake-formats` beneath `.bsim-v7-cards` when `showEmptyGuide` is active, and clarify `intake.v7.uploadTitle` / `intake.v7.uploadDesc` so users immediately distinguish folder import from single-file drop / `+ -> 文件`.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| `blank_intake` | unchanged | unchanged | unchanged | unchanged | `QuickstartDock` renders 3 cards + `intake.singleHint`; mixed PDF+XLSX shows `docReady`; standalone XLSX shows `excelWarn` |
| `active_subagent_result` | unchanged | unchanged | unchanged | unchanged | `ExpertToolCard` resolves 0.2.2 short names via `useProjection('subagentCatalog')`; unresolved short names & `external` hide inspect button |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `tool.view` slot props | `vendor/dsh/packages/client/ui-tool/src/client/tool/toolviews/ask-question-row.tsx` | `useProjection` and `useSessions` are passed to `tool.view` components |
| `subagentchat` resource URI | `vendor/dsh/packages/client/ui-subagent/src/client/sidebar-chat/index.tsx` | `parseSubagentChatAddress` requires real `SessionId` and `mode` in `one-shot \| continuable \| unknown` (refuses `external`) |
| `SessionInput` public contract | `vendor/dsh/packages/client/ui-conversation/src/client/contract/input.ts` | `pickFiles()` is internal to `ui-conversation`'s `InputHub`; external plugins guide users to drop or `+ -> 文件` without fake DOM clicks (`R-042`) |

- [x] Failure & degraded error paths (unresolved short name, `external` mode, standalone Excel, absent hooks) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (existing `createLatestAction` picker guard preserved untouched)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap (`probes/e2e/dom-replay.mjs`)
- [x] Keyboard Enter / Escape focus retention verified (`probes/e2e/dom-replay.mjs`)

## Alternatives

- Fake DOM click on `input[type="file"]` from Card 1: rejected by `R-042` (brittle private DOM coupling).
- Promote to openspec/rejected/: no (existing R-038 and R-042 already own the guardrails)

## Risks / Trade-offs

- Rendering `intake.singleHint` adds one compact 12px line beneath the 3 quickstart cards; verified via real Chrome `dom-replay.mjs` at `390x820` and `1280x800` for zero overflow and zero overlap.

## Migration Plan

- none (zero data/schema/profile migration).

# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-587` | Pending H2 `candidate_disposition` with `brief.ask` recommendation/advice options | Decision card displays `proceed_capped (Recommended)` instead of `adopt/revise/alternative/reject` | `tests/contracts/cockpit-documents.spec.mjs` :: `a pending candidate_disposition renders adopt/revise/alternative/reject without a Recommended tag` |
| `BUG-588` | Pending H1 `review_route` with authored illegal `rework`/`abandon` options | Unrecordable options render and legal `stop` is omitted | `tests/contracts/cockpit-documents.spec.mjs` :: `a pending review_route only renders recordable protocol options` |
| `BUG-590` | Lead reads `COMMUNICATION.md` H2 template | Zh/En H2 templates model `Adopt (Recommended)` | `tests/contracts/executive-language.spec.mjs` :: `the H2 card template in zh and en omits Recommended` |
| `BUG-575` | Closed case `p.ask.recorded` (`adopt`) differs from `brief.ask.options` (`proceed_capped`) | `AskOptions` omits `✓ Recorded` summary completely | `tests/contracts/cockpit-client.spec.mjs` :: `recorded candidate_disposition renders as a recorded row instead of vanishing` |
| `BUG-579` | Case is `not_ready` with active `p.ask.hitl` (e.g. `frame_run`) | `briefNotReady` hides the pending decision, options, and next step | `tests/contracts/cockpit-documents.spec.mjs` :: `not-ready brief with a pending frame_run HITL names the decision and its options` |
| `BUG-589` | `decisionDocument` mounts with pending `p.ask.hitl` | Studio omits `.bsim-hitl-cue` tag/focus and `brief.next` line shown in Brief | `tests/contracts/cockpit-documents.spec.mjs` :: `the Decision view and the Brief render the same pending HITL cue` |

## Context

- Checked rejected: `openspec/rejected/cockpit.md` (`R-037`..`R-046`) and `openspec/rejected/agent.md` (`R-014`..`R-018`): none conflict; keeps DSH native rendering, bilingual `dictionaries-{zh,en}.mjs` parity (`R-042`), and read-only projection discipline (`R-037`).
- Touched planes: deterministic UI presentation (`src/client/**`) and model-visible reference template (`COMMUNICATION.md`).

## Goals / Non-Goals

- Goal: Ensure every HITL decision surface (`COMMUNICATION.md`, `briefNotReady`, `briefDocument`, `decisionDocument`, `AskOptions`) shows protocol-valid options, honors the H2 no-recommendation policy, surfaces unmatched recorded decisions, and synchronizes HITL cues across Brief and DecisionView.
- Non-Goal: Turning cockpit `AskOptions` into an interactive write control (writing stays in Lead composer / `bsim decide`).

## Decisions

- Drive protocol option sets from `p.ask.hitl.options` (with `DEFAULT_HITL_OPTIONS` fallback in `packages/bizsim-pack/src/client/helpers.mjs`) inside `askWithRecorded`, preserving authored descriptions when `protocol_option` matches a legal option and using bilingual `hitl.option.*` / `hitl.consequence.*` keys otherwise.
- Clear `ask.recommended` unconditionally for pending `candidate_disposition`, and clear `ask.recommended` for `review_route` only when the recommended choice was filtered out.
- Render an explicit `✓ view.recorded` summary banner in `AskOptions` (`packages/bizsim-pack/src/client/primitives.mjs`) when `view.recorded` matches no item across all options (`view.unmatchedRecorded`), keeping `BUG-565` in-row tagging when matched.
- Share `nextStepLabel(t, p)` across `briefNotReady`, `briefDocument`, and `decisionDocument`.

## Alternatives

- Rewriting authored `DECISION.json` on disk to match HITL options: rejected (`R-037`, and `DECISION.json` assessment options legitimately describe business action choices while checkpoints track workflow gates).
- Hardcoding English fallbacks in TSX/JS renderers: rejected (`R-042` bilingual parity).
- Promote to openspec/rejected/: no (conforms to existing `cockpit/ui` and `R-017`/`R-037`/`R-042`)

## Risks / Trade-offs

- None blocking; if a test uses `elementReact` without `useState`, `AskOptions` safely falls back to fixed `!!props.expanded`.

## Migration Plan

- none

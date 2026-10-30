# Design

## Context

The new-case form collects a decision question, while `createCase()` does not pass it to `initRun()` and new runs retain `TBD in H0.`. `readQuestion()` and legacy compatibility logic currently treat a non-empty field as pending/confirmed according to field text, even when no H0 decision row exists. H0 offers only `confirm|revise|stop` and has no auditable candidate-draft authorization. Basis approval is digest-gated in the ledger but its separate native Ask is not consistently specified. No-candidate H1/H2 instructions conflict and the CLI only permits no-candidate H2 `adopt`.

## Goals / Non-Goals

**Goals**
- Persist the proposed question into the single RUN field and derive confirmation from the latest explicit H0 row.
- Keep all legacy cases pending when no H0 confirm row exists, without migrating their files.
- Capture optional candidate-draft authorization in the same H0 answer.
- Present Basis consent as a separate digest-bound Ask and keep no-candidate H1/H2 cards separate.
- Support all four approved no-candidate H2 outcomes.

**Non-Goals**
- Do not create `REQUEST.json`, another state writer, a parallel case-create route, or any candidate PEV aggregation/retry storage.
- Do not alter legacy gate sets except the cross-schema explicit-H0-confirm boundary.
- Do not redesign cockpit surfaces; retain read-only projections.

## Decisions

1. `RUN.md## Decision question` remains the sole question field. Initialization seeds the submitted question; `frame_run confirm` is the only confirmation fact. A `revise` row updates the displayed value but leaves it pending.
2. The H0 answer shape carries `authorize_candidate_drafting: true|false`; only explicit human `true` is persisted as authorization. Missing, timeout, and operator answers are false for human authorization.
3. Basis authorization stays a digest-bound `basis_authorize approve` row, preceded by an independent root-Lead Ask that shows the current digest/material summary. The row is written only after an explicit answer; no timeout-as-consent.
4. Keep one Ask per H0/H1/H2 checkpoint. Basis authorization is a separate control Ask and does not become an H0/H1/H2 business checkpoint. No-candidate H1 `finalize` is followed by a separate H2 card with the four dispositions.
5. Keep the existing run schema/file compatibility: legacy files are not migrated, but no legacy case without a `frame_run confirm` may advance as confirmed. The dependent `bizsim-candidate-pev` change owns candidate H1 composite set mapping.

## Alternatives

- Infer confirmation from a non-placeholder RUN question: rejected because form text is not a human decision row and this would bypass H0.
- Treat a legacy question as confirmed for compatibility: rejected because it has no provable H0 consent and the user approved one pending rule for every run.
- Ask a second H0 card for candidate authorization: rejected because the user approved authorization in the same H0 answer.
- Merge Basis consent into H0/H1/H2: rejected because it approves a separate digest-bound input snapshot, not a business disposition.
- Keep no-candidate H1/H2 merged: rejected because it contradicts the one-card-per-checkpoint contract and hides the later human disposition.
- Add a second request file for the proposed question: rejected because it creates a duplicate source of truth.

## Risks / Trade-offs

- [Compatibility] Existing/legacy cases without an H0 row become pending and cannot advance until a human confirms the displayed question. → Preserve their bytes and schema; show an explicit pending recovery action.
- [Authorization provenance] Model inference, default selection, or operator answers could be mistaken for human permission. → Persist the field on the human-owned H0 row and default false.
- [Digest drift] Basis can change after its Ask. → Retain the current digest equality gate and require a new approval after digest change.
- [Multi-row answers] A checkpoint may map one answer to multiple rows. → Define deterministic row mapping and test atomic/no-partial-write behavior in apply.

## Migration Plan

There is no bulk migration. New runs seed the existing RUN question field from the entry payload. Existing and legacy runs without `frame_run confirm` stay pending until a human confirms through the native H0 card. Any necessary run schema versioning is determined during apply from the existing migration policy; no archived run is rewritten silently.

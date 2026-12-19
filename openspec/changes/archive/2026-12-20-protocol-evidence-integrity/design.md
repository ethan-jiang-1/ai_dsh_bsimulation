# Design

## Context

- Checked rejected: R-019/R-021/R-023/R-024/R-029/R-032/R-033/R-034; the change restores the current protocol and evidence owners (publish receipt, research approval, brief/final gates, compass, PEV), without adding a writer, state field, or material route.
- Cluster E is Round 1 C7: protocol state/evidence round-trips. The common invariant is that a writer and every gate read the same current state and the same current evidence.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-839 | rerun then publish with old receipt; receipt-only with `seq:null` | stale deliverable proof accepted; non-integer seq accepted without DSH_HOME | `tests/lib/run/round1-protocol-evidence.spec.ts` :: publish rejects a pre-rerun receipt and a seq-less receipt-only publication |
| BUG-840 | later `research_approve reject`; blocked case | earlier approval still grants web/record/approve | `tests/lib/run/round1-protocol-evidence.spec.ts` :: research approval follows later revocation and block state |
| BUG-841 | H2 adoption, then `conditional_go` with pending critical guard | `writeBrief` succeeds and brief/final gates stay green | `tests/lib/run/round1-protocol-evidence.spec.ts` :: conditional_go critical guards block brief writing, brief gate, and final gate after H2 |
| BUG-842 | question starts `- phase:`; pending review_route; quick_review candidate route | structure/compass misread question text; CURRENT stale; candidates accepted | `tests/lib/run/round1-protocol-evidence.spec.ts` :: question-shaped control text and review_route keep CURRENT.md aligned; quick_review refuses candidates |
| BUG-843 | `a\|b` URL; reordered source columns; partial settings; retry with singular candidate | source/digest drift, custom pace lost, retry bypass | `tests/lib/run/round1-protocol-evidence.spec.ts` :: sources and digest tolerate escaped URL pipes and reordered source columns; settings partial updates and retry caps hold |
| BUG-844 | DSH v4 string `arguments` for `write` / `bash` with `workdir` | PEV anti-tamper misses Lead write evidence | `tests/lib/run/round1-protocol-evidence.spec.ts` :: PEV gate attributes DSH v4 string-argument writes and bash workdir to the Lead |

## Goals / Non-Goals

- Goal: all six protocol writes/reads agree on current state/evidence and reject stale or malformed evidence.
- Non-Goal: no state schema bump, no new phase/gate, no change to the existing `{ locale: null }` preserve-locale contract, no new PEV tool support.

## Decisions

1. **Rerun frees the old proof without breaking log-only evidence** — before rotating/committing state, `rerun` validates `logs/present.jsonl` with `assertContainedPath(..., { rejectSymlinks: true })` and captures the maximum pre-rerun event sequence (also considering the previous receipt). After commit it deletes the receipt and writes `logs/present.invalidated.json` with `invalidated_at`, `session_id`, and `max_seq`. `publishRun` applies the seq watermark only while the linked session still matches that `session_id`, accepting a receipt later than the timestamp and (when the watermark applies) after it, or a same-session delivery event with `seq > max_seq`; a relink to a new session relies on the fresh timestamp/new session log. An unreadable pre-rerun log is caught and falls back to the receipt seq or no watermark so rerun itself is not blocked by log corruption. A fresh log-only presentation therefore still works, while an old event can no longer stand in. Receipt-only publication also requires `Number.isInteger(receipt.seq)`. An existing but malformed/unreadable invalidation marker fails `publishRun` closed rather than being treated as no watermark.
2. **One approval truth** — `researchApprovalOf` finds the referenced confirmed approval, then rejects if a later confirmed `research_approve reject` exists or if `state.status` is `blocked`/`superseded`. The existing `webEgressDecision`, research record and command paths all call this one predicate; the probe's later reject and block state now deny.
3. **Same guard at every entry** — `adoptionGuardsRejection` is called by `writeBrief`, `checkBrief`, and `checkFinal` in addition to the adoption decision. A pending critical guard after H2 therefore cannot be rendered, self-attested, or pass final; a malformed `instrument.validation.conditions` container is returned as a gate/writer error instead of escaping as a raw throw. `checkReview` rejects `review_route candidates` on `quick_review` with a message naming `decision_review`.
4. **Compass scope and pending facts** — `compassValue` tracks the `## Question` heading and ignores question-scope lines; `keyLines` consumers filter `section !== 'question'`. `deriveCompass` overlays a pending `review_route` or `candidate_disposition` so a just-committed decision and the rendered compass agree.
5. **Digest is identity, not layout** — v2 basis digest finds `source_id` by header name and derives readiness blank/section only from the header; `checkSources` decodes Markdown-escaped pipes before comparing with JSON. v1 positional behavior is unchanged.
6. **Narrow settings/retry fixes** — partial run-settings updates retain custom text when no mode was sent, while explicit mode changes still work; `{ locale: null }` keeps the existing recorded locale (`cockpit/projection::preserve locale`, existing test). Single-candidate `select` invokes the same retry cap as the plural candidate list.
7. **v4 arguments are data** — `toolArguments` parses DSH v4 JSON-string `data.arguments` before shell command/target/workdir extraction (write, bash, str_replace_editor); object arguments keep working through the same path.

## Alternatives

- Promote to openspec/rejected/: no (restores existing protocol, brief, basis, and PEV contracts)
- Not chosen: a new persisted `provenance` field for receipts; the timestamp marker is local to the case and does not change state schema. Not chosen: deleting session-log evidence on rerun; the log is external and append-only.

## Risks / Trade-offs

- A rerun invalidates old presentation evidence by a case-local marker; after a fresh present receipt (later `presented_at`) publish succeeds again. Receipts from a host clock earlier than the marker will be rejected and need re-presentation.
- Strict latest-approval handling means an older approve cannot override a later reject; approved workflows after an explicit re-approve need the new approval id in the plan.
- `{ locale: null }` is intentionally left unchanged: Round 1's sub-claim contradicts the existing `preserve locale` contract and baseline test.
- v2 digest header lookup accepts reordered columns but not missing/duplicate source_id columns; those still fail via existing required-column checks.

## Migration Plan

none

## Open Questions

none

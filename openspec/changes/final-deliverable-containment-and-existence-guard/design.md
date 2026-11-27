# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-292` | Case with symlinked `deliverables` or `FINAL.md` escaping workspace | Clicking `FINAL` passes `dsh-resource://file/.../deliverables/FINAL.md` to host `openResource`, displaying outside file content | `tests/contracts/cockpit-documents.spec.mjs` :: `FinalLink and openDocument refuse symlinked or blocked final deliverables instead of handing to openResource` |
| `BUG-298` | Fresh `not_ready` case with no `deliverables/FINAL.md` | `briefNotReady` / `EvidenceFooter` renders clickable `FINAL` link that opens a missing-file error pane | `tests/contracts/cockpit-documents.spec.mjs` :: `briefNotReady omits FinalLink when deliverables FINAL.md does not exist` |

## Context

`projection.mjs` already sets `p.final = { path: 'deliverables/FINAL.md', exists: false }` both when `FINAL.md` is missing and when `finalFile(runDir)` rejects a symlink escape. Ambient components (`DeliverableTurnCard`, `SessionHeaderChip`) already guard on `p.final && p.final.exists`, while `FinalLink`, `EvidenceFooter`, `briefNotReady`, and `legacy` surfaces did not.

## Goals / Non-Goals

- Goals:
  - Enforce `props.finalExists === true` inside `FinalLink`.
  - Pass `finalExists: Boolean(p && p.final && p.final.exists)` from every `FinalLink` and `EvidenceFooter` site (`brief.mjs`, `process.mjs`).
  - Omit `EvidenceFooter` when neither `finalExists` nor any ran evidence document is present.
- Non-Goals:
  - Do not break delivered cases where `p.final.exists === true`.

## Decisions

- Enforce the gate at `FinalLink` (`if (props.finalExists !== true) return null`) rather than relying only on individual callers, ensuring defense-in-depth across `briefNotReady`, `legacy`, and `EvidenceFooter`.

## Alternatives

- Gate only inside `briefNotReady`: rejected because `briefDocument`, `decisionDocument`, `processDocument`, and `legacy` modes all render `FinalLink` and would still leak symlinked `FINAL.md` or show dead links.

## Risks / Trade-offs

- Synthetic unit fixtures that omitted `p.final` while testing `FINAL` rendering need `final: { path: 'deliverables/FINAL.md', exists: true }` to reflect real `buildProjection` payloads; this matches the actual backend schema.

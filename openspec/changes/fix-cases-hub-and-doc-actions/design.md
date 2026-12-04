# Design: fix-cases-hub-and-doc-actions

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-456` | Click `FINAL` or doc buttons in `CaseDetailPane` | Hardcoded `sessionId: null` causes `openCaseDocument` to return `false` silently | `tests/contracts/cockpit-cases-client.spec.mjs :: CaseDetailPane forwards non-null sessionId to FINAL and document links` |
| `BUG-457` | Filter Cases by `Active` or `Closed` with a `status=superseded` run (`phase !== 'closed'`) | Appears in `Active` and disappears from `Closed`, disagreeing with `All` | `tests/contracts/cockpit-cases-client.spec.mjs :: Cases filterTabs classify status=superseded under closed rather than active` |
| `BUG-459` | Preview doc under adopted/imported `runs/<slug>/...` | `CASE_PATH_RE` requires `case-`, returning `null` so `CaseDocActions` never mounts | `tests/contracts/cockpit-expert-onboarding.spec.mjs :: CaseDocActions matches adopted and imported non-case run directories while ignoring _inbox and hidden dirs` |

## Context

Client Cases hub and document actions (`packages/bizsim-pack/src/client/cases.mjs`, `surfaces/cases.mjs`, `surfaces/doc-actions.mjs`) under `cockpit/ui`.

## Goals / Non-Goals

- Goals: Forward a valid session ID into `CaseDetailPane` links, unify terminal-case classification across `groupCases` and `filterItems`, and match `CASE_PATH_RE` to the host's run directory naming rule (`!startsWith('.') && !startsWith('_')`).
- Non-Goals: Changing DSH's `dsh-resource://file/session/<id>/...` URI contract.

## Decisions

1. Export `isClosedCaseRow(row)` (`Boolean(row && (row.phase === 'closed' || row.status === 'superseded'))`) from `packages/bizsim-pack/src/client/cases.mjs` and call it from both `groupCases` and `filterItems` so there is one terminal predicate.
2. In `Cases` (`surfaces/cases.mjs`), resolve `detailSessionId = (selectedItem.row && selectedItem.row.sessionId) || resolvedSessionId || fallbackSessionId || null` and pass it into `CaseDetailPane`, which forwards `docSessionId = (selected.row && selected.row.sessionId) || props.sessionId || null` together with `preferRunHref: true` into `FinalLink`, `briefNotReady`, and `briefDocument` (`primitives.mjs`, `surfaces/brief.mjs`). `FinalLink` uses `preferRunHref` to preserve `/bizsim/final?run=<runPath>` as its fallback `<a href>` (instead of a potentially stale/unrelated `?session=`) while `onClick` and `EvidenceFooter` buttons still open documents via `docSessionId`.
3. Update `CASE_PATH_RE` (`surfaces/doc-actions.mjs`) so the run segment after `runs/` accepts non-`case-` slugs (`legacy-alpha`, `deal-q4`) using a lookahead excluding leading `.` and `_`, keeping `_inbox-*` and `.archive` excluded.

## Alternatives

- Allowing sessionless `openCaseDocument`: `vendor/dsh`'s `ui-sidebar-documentpreview` strictly validates `dsh-resource://file/session/<sessionId>/<path>` and rejects empty session IDs.

## Risks / Trade-offs

- If an entire workspace has zero open DSH sessions (rare standalone corner), `docSessionId` remains `null` and `FinalLink` falls back to its `<a href="/bizsim/final?run=...">` target without calling `openResource`.

## Migration Plan

`none`

# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-643 | `DELETE /bizsim/projection` | `200` + projection body | `routes-contract-hardening.spec.ts` :: projection refuses every non-GET verb with a coded 405 |
| BUG-644 | corrupt/directory/permission-denied `state.json` | raw parser/errno text in `400` | :: damaged state answers a coded portable refusal instead of a raw parser or errno string |
| BUG-645 | unreadable `deliverables/` | empty `400` from the host | :: an unreadable deliverables directory answers JSON instead of an empty 400 from the host |
| BUG-646 | one workspace with an unreadable `runs/` | whole cases batch `400 EACCES` | :: one unreadable workspace degrades its row instead of failing the whole cases batch |
| BUG-647 | a run set posted as a workspace | `200` + empty case list | :: the cases route names a run set instead of answering an empty workspace |
| BUG-648 | corrupt `_run-settings.json` | `500` + absolute path | :: a corrupt settings file answers a portable artifact-named refusal |
| BUG-649 | `mode=reset` with no live agent | `200` for a no-op | :: a reset against a session with no live agent reports the refusal instead of success |
| BUG-650 | directory intake import | converted body in `files[]`/manifest | :: intake import answers metadata only and does not persist document bodies in the manifest |
| BUG-651 | `run=<workspace>` with one linked run | `404 not-a-run` | :: a workspace-shaped run parameter resolves its single linked run |
| BUG-652 | relative/`..`-shaped `run` | resolved against the host cwd | :: relative run values are refused as not-a-run even when they resolve to a real run |

## Context

- Checked rejected: `R-044` (read routes keep strict run-bundle containment and
  never restrict reads to registered workspaces), `R-045` (Cases stays scoped to
  registered workspaces), `R-001` (never edit `vendor/dsh`).
- Owners: `packages/bizsim-pack/src/cockpit/routes.ts` (all nine routes),
  `packages/bizsim-pack/src/cockpit/cases.ts` (workspace rows),
  `packages/bizsim-pack/src/host/workspace.ts` (`enterSession`),
  `packages/bizsim-pack/src/lib/ingest.ts` (manifest + response),
  `packages/bizsim-pack/src/lib/check.ts` (`runGate`),
  `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts` (`status`).
  Touched plane: deterministic software plane only; no model-visible carrier.
- Constraints measured, not assumed: the host webserver turns a thrown route
  handler into an empty `400` with no content-type
  (`vendor/dsh/packages/host/webserver/src/index.ts:549-557`), so a throw is not
  a refusal; `readState` rethrows the raw `JSON.parse`/`fs` error; the client
  classifies by `code` and renders `body.error` verbatim.

## Goals / Non-Goals

- Goals: one refusal vocabulary (`code` + portable message + host-log detail) on
  every read route; the documented `run=<workspace>` and `--gate a/b` forms work;
  a per-workspace failure degrades its row; no success body changes except the
  undeclared intake `markdown`.
- Non-Goals: client rendering of the new codes, Cases card redesign, gate
  semantics, and any `vendor/dsh` change.

## Decisions

- **One classification point per route, not a shared mux.** Each handler decides
  its own refusal because each has a different "what is damaged" answer
  (`state.json`, `deliverables/`, `runs/`, `_run-settings.json`); a shared error
  mapper would have to guess the artifact.
- **Log the real reason, answer the portable one.** `emitHostTrace` keeps the
  parser/errno/path text in `bizsim-host.jsonl`; the body carries only the code
  and an artifact name. This keeps `probe:dev-incident` able to explain a 400
  without exposing host paths to the page.
- **`runFrom` refuses relative before resolving.** The contract says relative
  values are `not-a-run`; resolving them against the host cwd makes the answer
  depend on where the server was started.
- **The linked-single-run branch serves the run.** The route is read-only under
  the documented local single-user threat model (`R-044`); the alternative (a
  coded "bound to another session" refusal) keeps the client's documented
  `run=<cwd>` FINAL link broken, so the contract wins.
- **`reset` refuses instead of no-oping.** `host/workspace.ts:551-556` says
  `enterSession` never throws and bind/view already refuse a session with no
  live agent; a 200 for an unmoved session is the one outcome the caller cannot
  detect.
- **Intake keeps the body in memory, not in the wire.** `BP.md` and
  `extracted/*.md` already carry the text; the manifest becomes metadata and the
  201 stays O(summary).

## Alternatives

- A shared `refusal(status, code, artifact, detail)` helper used by every route:
  rejected for now because three routes still need bespoke status choices
  (`200 no-run` vs `404 not-a-run` vs `400 state-unreadable`); revisit if a
  fourth artifact class appears.
- Making a damaged `state.json` degrade to a `200` with an `errors[]` field:
  rejected because the projection has no meaningful segments to serve without
  state; the Cases list (not this route) is the surface that degrades a run.
- Keeping the intake `markdown` for client preview convenience: rejected because
  no client reads it and the spec declares metadata only.
- Promote to openspec/rejected/: no (local route-contract decision, no cross-change repeat)

## Risks / Trade-offs

- **Clients that keyed on `500` for settings** now see `400`; the only consumer
  is the Settings panel, which retries on any failure, so the visible effect is
  the same error state with a better message.
- **`runSet` rows** are new fields; the client ignores unknown fields today, and
  the Cases home keeps rendering the same "no cases" list until a follow-up
  surfaces the row.
- **`finalRoute` now swallows non-grammar errors into `unreadable-final`**; a
  programming error inside `finalFile` would be masked. The trade-off is accepted
  because the route is a single predicate and the host log keeps the message.

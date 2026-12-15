# Feedback, traces, and logs

> Read when: you are adding a feedback, trace, or observation path.

The chain is: **feedback → test/check → trace → decision → artifact**. It must
not become a second event store.

## One raw trace: the DSH session log

The DSH session log is the canonical execution trace. It records model-visible
messages, tool calls and results, HITL questions/answers, and `present`. We do
not copy it into the run bundle, we do not append custom `SessionEvent` types
(DSH forbids unknown non-ignorable session events from external plugins), and we
do not invent a parallel event stream.

Operational host decisions that have no session-event home — monotonic `ctx.tools.guard()`
egress denials, headless HITL hits, Cockpit `/bizsim/*` 4xx/5xx refusals, and
read-only `tools/result` runtime anomaly observations — emit through Cordis
`ctx.logger('bizsim:...')` and persist via a disposable `ctx.logger.exporter()`
as redacted, byte-bounded rotating JSONL under `$DSH_HOME/logs/bizsim-host.jsonl`
(with a single `.1.jsonl` backup, capturing host `warn`/`error` records as well).
This host log is non-authoritative diagnostic telemetry: write failures degrade
silently and never disrupt boot or execution.

Execution evidence is **local to the DSH home**, but a run bundle is portable.
When the host half observes `present`, it writes one run-relative row to
`logs/present.jsonl`. `bsim publish` treats a readable log as the evidence and
requires the receipt to reconcile to it by `seq`/`call_id`; only when no log is
reachable is the receipt the evidence (`receipt-only`). A run moved with a
receipt can publish; without one, the log is the only source, `TRACE.md` remains
a derived projection, and a handoff still carries FINAL, decisions, checks, the
receipt, and the run artifacts rather than the raw log.

The run bundle stores only **pointers and curation**:

| Artifact | Role | Writer |
|---|---|---|
| `state.json#session_id` | links the run to its DSH session; the session is created on the project workspace and bound to the run | `bsim session` |
| `human/FEEDBACK.md` | curated human/system feedback rows | `bsim feedback` |
| `logs/checks.md` | product gate audit (append-only) | `bsim init`/`advance`/`rerun`/`archive`/`restore`/`accept-pack`/`migrate-case`/`publish`; a failing `bsim check` |
| `logs/present.jsonl` | portable present declaration | the host half on `deliverables/presented` |
| `journal.md` | human-readable run diary | `bsim` (`session`, `block`, `rerun`, `research accept`) and agents |
| `logs/session-summary.json` | the projection **frozen at close**, with when it was taken and which log it came from | `bsim` on `advance --to closed`, while the log is still readable |
| `TRACE.md` | **derived** projection; never authority | `bsim trace --write` (needs `DSH_HOME` to resolve the log path) |
| `deliverables/FINAL.md` | terminal deliverable | Lead, then `present`; `bsim publish` verifies the presented record |

## Feedback rows

Every row names: timestamp, phase, source (`human`/`system`), session id,
feedback text, disposition (`pending`/`accepted`/`deferred`/`rejected`),
route (`polish`/`rerun`/`new_run`/`new_project`/`human_decision`), and
evidence (a test, a gate, a decision, or a path). A block request uses
`human_decision`.

Examples:

- H1 says "the churn assumption is unsupported" → `human/FEEDBACK.md` + a
  new issue card if it changes the model.
- A test fails → a bug card + a red test; the fix lands with the test.
- A model turn contradicts the basis → feedback row + D-ID review.

## Development feedback loop

1. **Observe** — a test, a gate, a probe, a real UI turn, or a human review.
2. **Record** — open an issue or bug card (see [dev-loop](../engineering/dev-loop.md));
   product feedback also goes to `human/FEEDBACK.md`.
3. **Reproduce** — a failing test or deterministic check, before the fix.
4. **Fix** — narrow slice; update the owner artifact.
5. **Prove** — `pnpm verify`, `pnpm test`, and the narrowest behavior check.
6. **Trace** — link the session (`bsim session`), append feedback
   (`bsim feedback`), and regenerate `TRACE.md` if needed (`bsim trace --write`).
7. **Decide** — change-scoped reasoning goes to the change `design.md`; any
   durable rejected route passing admission goes to [openspec/rejected/](../../openspec/rejected/README.md).

## Evidence classes

- `deterministic test` — keyless, repeatable.
- `accepted-contract consistency` — spec/implementation agreement.
- `controlled observation` — a real UI/model/probe run; not a regression gate.
- `human review` — a named human accepts the judgment.

`bsim check --gate trace` proves the session link resolves, the log's `session`
header `cwd` is the run's project workspace by canonical path, and the log's
last committed working-directory change (`workspace-root/change` on DSH 0.3.0; legacy
`working-directory/change` in stored logs) is the run directory. It also requires
`agentPreset: lead`, the Lead tool face (`ask_user_question`, `present`,
`analyst`/`critic`/`panelist`/`validator`), an assistant message, and a last turn that ended with
`turn/end`. A cwd-is-run session is legacy and rejected; a log bound to another
workspace, a missing or foreign working-directory change, a failed last turn,
or an unsupported log generation fails. One session belongs to one run.
The gate does not depend on system-prompt prose; the prose remains a `bsim
trace` output, not a gate input. The normative requirement is
[run/evidence](../../openspec/specs/run/evidence/spec.md) and [run/gates](../../openspec/specs/run/gates/spec.md); this page
explains it. It does not prove answer quality or that the feedback is true.

`bsim trace` prints a derived summary and an **execution-symptoms** block read
from the same log: events, skipped lines, turns/steps, tool errors, LLM retries,
aborted turns, permission events, child sessions (preset/depth/label), the run goal phase/rounds, the last assistant text, and the
last tool error. `bsim trace --json` returns the same facts as an object for a
script; `bsim trace --events [--tail n]` prints the timeline (turn, tool, retry,
answer rows, with tool errors tagged) so a recorded symptom can be re-read
without another model call; `bsim trace --orphans` lists sessions whose log ran
in this workspace but that the run does not link (probe leftovers, child
subagent sessions). Symptoms are evidence of what happened, not a verdict.

## Known gaps

- No dedicated replay UI; live observation is the DSH Web UI,
  `probes/e2e/session.ts` (start GUI + Chrome, drive a turn, assert the page's
  session matches the log's workspace `cwd`, screenshot the completed answer),
  `probes/session/` (headless turn + raw trace), and
  `probes/e2e/dsh-page.ts` / `probes/e2e/dom-replay.ts` (keyless page/DOM render + screenshot).
- Page replay is a dev probe, not a gate: `probes/e2e/page-replay.ts` opens an
  existing sidebar session and its Decision view, then screenshots the rendered
  projection with no prompt and no model. It refuses a legacy, error, not-ready,
  or no-workspace surface, and matches `--expect` inside the rendered
  `.bsim-doc` rather than the whole page: a legacy notice also contains
  `FINAL`, so body-text matching alone can go green on a fallback. Page evidence
  is a PNG plus the probe's JSON report under `runtime/e2e/`; freeze it into
  `snapshots/visual/` only when the page contract changes. The model-free
  surface replay is `tests/contracts/cockpit-documents.spec.ts`: it renders
  Brief, Decision, and Process documents from a fixture projection, with no
  Chrome and no model.
- `--workspace` is a claim, and the page probe tries to make it true for the
  **project**: it reads the workspace chip, selects a registered target through
  the page picker, and refuses before typing when the target is not listed. A
  stale remembered workspace cannot send the turn into another project. A
  run-level claim still needs the bound `workspace-root/change` (legacy `working-directory/change` in stored logs) from
  `bsim trace`; the probe does not yet assert it. The report's `presetSeat` is
  page context, and `sessionPreset` is authority.
- A project workspace can accumulate unlinked sessions from probes and
  child sessions. `bsim trace --orphans [--json]` lists them with ids and mtimes; it
  never deletes or rewrites a log and writes nothing into the run. Cleanup stays
  a human decision; T-018 is run retention, not session-log retention.
- `bsim trace` is a summary, not an event replay. The session log is the replay
  source.

## See also

- Phase and state writes: [run-state](run-state.md)
- The page probe: [e2e probe](../../probes/e2e/README.md)
- Acceptance faces: [evaluation](../engineering/evaluation.md)

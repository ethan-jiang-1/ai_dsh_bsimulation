# 70 — Feedback, traces, and logs

The chain is: **feedback → test/check → trace → decision → artifact**. It must
not become a second event store.

## One raw trace: the DSH session log

The DSH session log is the canonical execution trace. It records model-visible
messages, tool calls and results, HITL questions/answers, and `present`. We do
not copy it into the run bundle and we do not invent a parallel event stream.

The run bundle stores only **pointers and curation**:

| Artifact | Role | Writer |
|---|---|---|
| `state.json#session_id` | links the run to its DSH session | `bsim session` |
| `human/FEEDBACK.md` | curated human/system feedback rows | `bsim feedback` |
| `logs/checks.md` | product gate audit (append-only) | `bsim advance` |
| `journal.md` | human-readable run diary | agents |
| `TRACE.md` | **derived** projection; never authority | `bsim trace --write` (needs `DSH_HOME` to resolve the log path) |
| `deliverables/FINAL.md` | terminal deliverable | Lead, then `present`; `bsim publish` verifies the presented record |

## Feedback rows

Every row names: timestamp, phase, source (`human`/`system`), session id,
feedback text, disposition (`pending`/`accepted`/`deferred`/`rejected`), and
evidence (a test, a gate, a decision, or a path).

Examples:

- H1 says "the churn assumption is unsupported" → `human/FEEDBACK.md` + a
  `_backlog` issue if it changes the model.
- A test fails → `_backlog/bugs/` + a red test; the fix lands with the test.
- A model turn contradicts the basis → feedback row + D-ID review.

## Development feedback loop

1. **Observe** — a test, a gate, a probe, a real UI turn, or a human review.
2. **Record** — `_backlog/issues/` or `_backlog/bugs/`; product feedback also
   goes to `human/FEEDBACK.md`.
3. **Reproduce** — a failing test or deterministic check, before the fix.
4. **Fix** — narrow slice; update the owner artifact.
5. **Prove** — `pnpm verify`, `pnpm test`, and the narrowest behavior check.
6. **Trace** — link the session (`bsim session`), append feedback
   (`bsim feedback`), and regenerate `TRACE.md` if needed (`bsim trace --write`).
7. **Decide** — durable tradeoff goes to `docs/decisions.md` or the change
   `design.md`.

## Evidence classes

- `deterministic test` — keyless, repeatable.
- `accepted-contract consistency` — spec/implementation agreement.
- `controlled observation` — a real UI/model/probe run; not a regression gate.
- `human review` — a named human accepts the judgment.

`bsim check --gate trace` proves the session link resolves, the log contains
`agentPreset: lead`, the BizSim persona, the Lead tool face (`ask_user_question`,
`present`, `spawn_teammate`), an assistant message, and a `turn/end`. It does not
prove answer quality or that the feedback is true.

## Known gaps

- No session cockpit yet; live observation is the DSH Web UI,
  `probes/session/` (headless turn + raw trace), and
  `probes/cdp/page-probe.mjs` (real page render + screenshot).
- No snapshot replay yet; controlled observations are recorded as research
  notes, not frozen fixtures.
- `bsim trace` is a summary, not an event replay. The session log is the replay
  source.

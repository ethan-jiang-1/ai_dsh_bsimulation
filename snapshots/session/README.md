# Session snapshots

Every directory here is one recorded-session scenario for DSH's snapshot
kit: a closed `snapshot.yml`, `session[.vN].jsonl` replay input, the pin
owner's request sidecars, and — when the scenario mutates the workspace — a
committed `workspace.expected` oracle tree. The rules live in
[../AGENTS](../AGENTS.md).

Synthetic fixtures that only exercise the trace **reader** are not replay
input and live under `tests/fixtures/session/` (`lead-l1.v4.jsonl`).

## lead-bsim-init — the first tool-calling scenario

[`lead-bsim-init/`](lead-bsim-init/README.md) is `recording: authored`: one Lead
turn that calls `bash` to run the real `bsim init`, with the whole landed tree
committed as `workspace.expected/`. It borrows `lead-short`'s request sidecars
(same preset) and is replayed by `tests/evidence/snapshot-scenarios.e2e.mjs`,
which iterates every scenario directory that carries a `snapshot.yml`.

## lead-short — the recorded-turn baseline

[`lead-short/`](lead-short/README.md) holds one real Lead turn, recorded
2026-11-13 from the Web profile and projected to a normalization fixed point:
`{{system}}`/`{{tools}}` tokens, typed identities, no telemetry events. Its
title page carries the provenance, the replay recipe, and the refresh rules;
`tests/evidence/recorded-turn.spec.mjs` pins the fixture shape and
`tests/evidence/snapshot-manifests.spec.mjs` asserts the fixed point.

`lead-short/snapshot.yml` declares the scenario for DSH's closed manifest parser
(profile `web`, `recording: live`, header class `lead` as the pin owner).
`lead-short/system-prompt.expected.md`, `lead-short/tool-schemas.expected.json`,
and `lead-short/skill-catalog.expected.md` are that class's request sidecars:
the assembled prompt's stable half, every tool schema, and the
`<available_skills>` catalog message (skills travel as a user message, not in
the system prompt), compared verbatim by the replay. The prompt's tail is DSH's
runtime context (checkout path, GUI URL), which is environment-bound and stays
out of the pin.

Refresh the sidecars from today's assembly — never hand-edit them:

```sh
BSIM_SNAPSHOT_REFRESH=1 node --import ./checks/test/preload.mjs --test tests/evidence/recorded-turn-replay.e2e.mjs
```

The mode writes all three sidecars and prints their paths; review the diff
before committing. It is never set in CI, and it does not re-record the model
stream.

Project a newly recorded log (or re-project an old one) to the fixture shape:

```sh
node tools/evidence/project-session.mjs --in <session.vN.jsonl> --drop <event,type,...>
node tools/evidence/project-session.mjs --in <session.vN.jsonl> --check
```

The tool refuses to write if the projection would touch an `assistant/message`
replay script (everything in `data` but `message.id`, `stream` included) or
would not reach a fixed point.

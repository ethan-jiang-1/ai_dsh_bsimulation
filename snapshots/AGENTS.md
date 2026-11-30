# AGENTS.md — recorded-session snapshots

`session/` holds tests whose committed session JSONL is replay input and
expected persisted output, under DSH's rules
(`vendor/dsh/snapshots/AGENTS.md`). DSH keeps every other expected output beside
its owning package; this repository deliberately folds two more kinds under the
same "evidence, not prose" umbrella — the assembled model-visible surface
([surface/README](surface/README.md)) and page-contract freezes
([visual/README](visual/README.md)) — and each of those READMEs states its own
tier. An expectation that a recorded session does not drive, and a synthetic
fixture that only exercises the trace reader, belong under `tests/`, not here.

## One scenario, one directory

```text
snapshots/session/<scenario>/
├── snapshot.yml                 # the closed manifest (below)
├── session.v4.jsonl             # replay input and expected transcript
├── system-prompt.expected.md    # sidecar: only on the header-class pin owner
├── tool-schemas.expected.json   # sidecar: only on the header-class pin owner
├── skill-catalog.expected.md    # sidecar: the <available_skills> user message
└── workspace.expected/          # independent oracle when workspace.final: true
```

`snapshot.yml` is a **closed** schema: `version: 1` plus only the keys the
`@deepseek-ai/dsh-session-snapshot` parser accepts — `scenario`, `profile`,
`composition`, `recording`, `header`, `replay`, `platform`, `permission`,
`environment`, `workspace`, `input`, `session`, `sessionFormat`. An unknown key
fails the parse; `!!js` is refused. Read the vendored
`vendor/dsh/packages/test-support/session-snapshot/src/manifest.ts` before adding
a field, and parse the manifest in the suite rather than trusting a hand copy.

## Generations

Parent fixtures are `session[.vN].jsonl`; child roles are
`session.<ordinal>[.vN].jsonl`. `v0` omits `.v0`; a positive version is lowercase
`.vN`; the filename version must equal the header's `version`. A directory may
keep several generations, and replay selects the numerically highest per role.
A write never renames or deletes a committed generation.

## The fixture is a fixed point

A committed `session[.vN].jsonl` is what DSH's `scrubSessionSnapshot` and
`redactSessionSnapshotIds` leave behind, unchanged by a second pass. The body
`seq`/`time` envelopes are gone, the system prompt is `{{system}}`, the request
tools are `{{tools}}`, the cwd is `{{cwd}}`, and identities are typed tokens
(`{{session:N}}`, `{{rpc:N}}`, `{{message:N}}`). A reasoning signature inside
`replayState` is replay script, not an identity, and is left as recorded.
Project with `node tools/evidence/project-session.mjs` — never by hand — and
let `tests/evidence/snapshot-manifests.spec.mjs` assert the idempotence on
every fixture; that guard has an inline-prompt negative control.

## The request sidecar

A recorded JSONL does not carry the assembled prompt or tool schemas: their text
lives once, in the sidecars. Exactly one scenario per `header.class` is the pin
owner and commits `system-prompt.expected.md`, `tool-schemas.expected.json`, and
`skill-catalog.expected.md`; another scenario may borrow them by naming its
class. The skill catalog is a **user** message (`<system-reminder>` +
`<available_skills>`), so pinning the system prompt alone would miss every skill
description. A comparison that has re-normalized the prompt away proves nothing
about what the model received.

## The workspace is an independent oracle

A scenario that changes the workspace sets `workspace.final: true` and commits
the complete result under `workspace.expected/` (use the ignored `.empty` marker
for a genuinely empty tree). Compare the whole tree, not the files you expected
to be added. Two exceptions are allowed and must be named in the scenario README:
values that move on every run or every pack edit are typed-token normalized on
both sides (`{{time}}`, `{{digest}}`, `{{cwd}}` — the same trade DSH makes for
its session fixtures), and a gitignore that would make git ignore its own
siblings is asserted inline instead of committed. **Record and refresh never rewrite `workspace.expected/`**: model
prose and a successful tool result do not prove the external effect, so the
expectation is edited only by a maintainer reviewing a behavior change.

## Refresh discipline

- Only a named maintainer records, refreshes, or edits a fixture; a change that
  touches one says why.
- Replay proves that today's assembly still reproduces a known trajectory. It
  never proves that the current model would choose the same tools, person or
  wording — that is a live run, not a snapshot.
- Disable `session-title-llm` in a replay composition: its fire-and-forget title
  call races the loop for the session's replay cursor (DSH hit this and disables
  it in every replay patch).
- Every refreshed diff is reviewed. A green refresh that nobody read is a
  regression accepted silently.

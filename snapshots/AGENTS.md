# AGENTS.md — recorded-session snapshots

This tree holds tests whose committed session JSONL is replay input and expected
persisted output. Anything else stays with its owner: the assembled model-visible
surface is [surface/README](surface/README.md), screenshots are
[visual/README](visual/README.md), and an expectation that a recorded session
does not drive belongs under `tests/`, not here.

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

## The request sidecar

A recorded JSONL does not carry the assembled prompt or tool schemas inline: the
`system/message` body is `{{system}}` and `request/header` carries `{{tools}}`.
Exactly one scenario per `header.class` is the pin owner and commits
`system-prompt.expected.md`, `tool-schemas.expected.json`, and
`skill-catalog.expected.md`; another scenario may borrow them by naming its class.
The skill catalog is a **user** message (`<system-reminder>` + `<available_skills>`),
so pinning the system prompt alone would miss every skill description. A comparison that has re-normalized the prompt
away proves nothing about what the model received.

## The workspace is an independent oracle

A scenario that changes the workspace sets `workspace.final: true` and commits
the complete result under `workspace.expected/` (use the ignored `.empty` marker
for a genuinely empty tree). Compare the whole tree, not the files you expected
to be added. **Record and refresh never rewrite `workspace.expected/`**: model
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

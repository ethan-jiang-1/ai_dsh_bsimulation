# Design

## Context

The headless profile does not mount `@deepseek-ai/dsh-credentials-local`, so a
`dsh headless` turn cannot see the stored `DEEPSEEK_API_KEY` (the env fallback
works, but the card wanted the real profile). The `bizsim` Web profile mounts
the store; a real Lead turn was driven over the Web RPC with
`compression: none`, then the same profile was patched with
`@deepseek-ai/dsh-llm-replay` and the turn replayed with the credential file
moved aside. The raw log had `seq`/`time` envelopes and no `surfaceOp`, so it was
projected for the replay parser (which rejected the raw shape).

## Goals / Non-Goals

**Goals.** One real recorded turn whose model-visible surface and answer are
pinned by a keyless test; a replay recipe that was actually run; a human-only
refresh rule.

**Non-Goals.** Automatic re-recording; a CI Web-loop replay; a second parser.

## Decisions

**D1. The fixture is projected, and the projection is part of the contract.**
`session.v4.jsonl` keeps the v4 header and every event payload, removes body
`seq`/`time`, and adds `surfaceOp: append` to message events (the replay
parser's shape). The test refuses any envelope that creeps back.

**D2. The test pins the transcript, not the loop.** The keyless loop replay ran
locally (credential file absent, `BIZSIM-LEAD-RECORD-OK` returned); turning that
into a CI test needs a real tarball home and a Web server. The fixture test is
the portable guard; the replay is the L1 evidence with its recipe in the README.
The limit is named, not hidden.

**D3. Persona, tools, and answer are the surface.** The test asserts BizSim +
Lead + 决策简报 in the system message, 23 tools including `panelist` /
`validator` / `present` / `ask_user_question`, provider `deepseek-official`, and
the exact answer. A persona/tool change fails the test and asks for a new
recording review.

**D4. Refresh is a human action.** Only a human records a new turn, reviews the
transcript, projects it, and records why. No script regenerates the fixture; a
hand-edited answer is a contract change, not a test fix.

**D5. Secret-free by construction and by test.** The session log carries no API
key; the test refuses `sk-…` strings. The replay run itself was keyless
(credential moved aside, no env key), so the evidence does not depend on a
secret at rest.

## Alternatives

- **Use the raw 49KB log as the fixture.** Rejected: the replay parser rejects
  body envelopes; the projection is the documented fixture format.
- **Record with the headless profile.** Rejected: it lacks the pack's Lead
  preset and the credentials store; the turn would not be BizSim.
- **Answer-only snapshot.** Rejected: loses the persona/tool surface that makes
  the turn BizSim.
- **A full CI Web-loop replay now.** Deferred: it needs the pack's tarball home,
  a Web server, and a replay overlay; that is a separate entry-lane change.

## Risks / Trade-offs

- **Fixture rot.** A persona/tool change fails the test; the fix is a reviewed
  re-record, not an edit. That is intended.
- **The projection is hand-written.** Documented in the README; the test checks
  its invariants; a future normalizer can replace it.
- **The test is not the loop.** Named in the test title/README; the L1 replay
  was run and its exact recipe is recorded.
- **Absolute cwd/session id in the header.** Provenance, not a secret; a future
  normalizer may tokenize them.

## Migration Plan

1. The fixture, README, and test land together.
2. The recorded-turn card closes; the umbrella issue closes after its evidence.
3. A later change may add the entry-lane loop replay; it replaces the recipe,
   not the fixture.

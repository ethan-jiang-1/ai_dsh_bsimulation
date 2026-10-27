# Design

## Context

`session-log.mjs` holds `LOG_CANDIDATES = ['session.v4.jsonl.zstd',
'session.v4.jsonl', 'session.v3.jsonl.zstd', 'session.v3.jsonl']`, a manual
zstd frame scanner, and `readSessionText`, which decompresses every frame.
`readSessionHeader` reads the whole text and returns the first `session` event.
`trace.mjs` compares `path.resolve(summary.cwd)` with `path.resolve(runDir)`.
`gates/trace.mjs` checks `/BizSim|推演主编|商业推演/` against the system text.
`findWorkspaceSessions` reads a header from every session under the home.

## Goals / Non-Goals

- Goal: unsupported DSH generations fail with an actionable message.
- Goal: a header read does not decompress the whole log.
- Goal: symlinked case paths compare correctly.
- Goal: the trace gate checks the preset/tool evidence, not prompt prose.
- Non-goal: writing logs, adding an event, or supporting an unknown format by
  guessing.
- Non-goal: replacing the host's `sessionQuery`; the CLI has no `ctx`.

## Decisions

- **One generation table.** `SUPPORTED_GENERATIONS = ['v4', 'v3']` (newest
  first) drives `LOG_CANDIDATES`; `describeSessionLookup` adds
  `unsupported: ['v5']` when a `session.vN` file exists that is not in the
  table. The error names the supported list and the pack's `engines.dsh`.
- **Header reads are frame-wise.** `scanFrames` already returns frame offsets;
  `readSessionHeader` iterates frames, decompresses one, parses lines until a
  `session` event, and returns `null` only after all frames. `readSessionText`
  keeps the full read for summaries. A corrupt frame fails with the same
  "bad zstd framing" message.
- **Canonical path is the comparison.** `trace.attachSession`, `traceFacts`/
  `cwdMismatch`, `gates/trace`, and `findWorkspaceSessions` use
  `canonicalPath` on both sides. `canonicalPath` already resolves the deepest
  existing ancestor and preserves missing segments.
- **The trace gate's identity is structural.** It requires
  `agentPreset === 'lead'`, the Lead tool face (`ask_user_question`, `present`,
  `spawn_teammate`), an assistant message, and `turn/end`. The system text is
  still summarized in `bsim trace` but is not a gate input. This removes a DSH
  prompt-text dependency while keeping the provenance claim.
- **Fixtures are generated, not checked in as binaries.** A test builds a
  two-frame zstd log with the header in the second frame and asserts the header
  read; a second test creates `session.v5.jsonl` only and asserts the
  unsupported message.
- **Receipt-first remains a separate change.** This adapter does not depend on
  the present receipt; publish still has the log path.

## Alternatives

- **Add v5 to the candidates.** Guessing an unverified format is how a future
  DSH becomes a silent wrong read; the failure must be loud.
- **Use `session.header.cwd` only.** The header is in the log; a CLI cannot get
  it from a live session. Reading the header is still the supported path.
- **Keep the prose check and add a fallback.** A fallback that accepts any
  prompt makes the gate unable to go red; remove it and rely on the structural
  evidence.
- **Read the whole log for the header.** Correct but O(log) per session; the
  frame-wise read is the same code with a bounded stop.

## Risks / Trade-offs

- [A future header is not in the first frame] → The loop continues until the
  session event or the end; only the frames up to the header are decompressed.
- [A symlinked case and a real path both exist] → Canonical path equality is
  the intended rule; the trace output still shows the original cwd.
- [The prose marker was a real persona check] → The preset/tool face is the
  stronger, stable signal; the persona text is a presentation detail.
- [An unsupported generation is actually readable] → The error says which
  versions are supported and how to update; the user can pin the pack that
  supports it.

## Migration Plan

No data migration. Existing v3/v4 logs continue to work. A home with only an
unsupported generation now fails with the list instead of "not found". A
trace recorded under the old prose rule remains readable; a new trace check
uses the structural rule.

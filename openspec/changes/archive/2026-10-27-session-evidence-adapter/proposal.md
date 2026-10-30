# Proposal: 2026-10-27-session-evidence-adapter

> **Archive status: amended (2026-10-30).** History, not current authority.
> D76 and the streaming-log change replaced the receipt-preferred wording with
> log-first evidence. The v3/v4 adapter and the no-prompt-prose trace rule
> survive. See [STATUS.md](../STATUS.md).


## Why

The CLI reads DSH session logs directly: it hard-codes v3/v4 candidates,
decompresses every frame to find the header, scans every session for a cwd
match, and the trace gate requires a prose string from the system prompt. A
new DSH session generation or a prompt/layout change fails as if BizSim were
broken, and a symlinked case can fail the `path.resolve` cwd comparison. Large
homes also pay a full-log decompression per session for `--orphans`.

## What Changes

- One adapter owns the supported generations (`v3`, `v4`), returns an explicit
  `unsupported` reason when it sees another `session.vN` file, and reads the
  header frame-by-frame instead of decompressing the whole log.
- Session cwd comparisons use `canonicalPath` from `paths.mjs` in attach,
  publish/trace facts, the trace gate, and the orphan scan.
- The trace gate identifies a Lead run from `agentPreset`, the Lead tool face,
  an assistant message, and a completed turn; the system-prompt prose check is
  removed from the gate and remains only in the trace output.
- A v4 multi-frame zstd fixture and an unknown-generation fixture are added.
- 明确不做：no new session event type, no log writes, no attempt to parse an
  unknown generation, and no change to the DSH log format.

## Capabilities

### New Capabilities

- none: `run-protocol` owns the trace gate and session linking.

### Modified Capabilities

- `run-protocol`: session-log access has one supported-generation adapter and
  the trace gate no longer depends on prompt prose.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/session-log.mjs`,
  `src/lib/trace.mjs`, `src/lib/gates/trace.mjs`, `src/lib/paths.mjs` (reuse),
  `src/lib/publish.mjs` (canonical path), and the session/trace tests.
- Compatibility: a v3/v4 log behaves as before; an unknown generation fails
  loud with the supported list; a symlinked case now matches; a trace without
  the prose marker but with the Lead preset/tool face passes.
- Acceptance: multi-frame header read, unknown v5 message, symlink cwd match,
  trace gate preset/tool-face behavior; `pnpm verify` and `pnpm test` green.

## Decomposition

- source_issue: `2026-10-27-session-evidence-adapter`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one "session evidence adapter" contract; format support,
  canonical path, and the gate's evidence are the same read boundary.
- not_split_because: a format adapter without canonical paths still misjudges
  a symlinked case; a gate change without an unsupported-generation path still
  fails silently on a future DSH.
- landing_order: adapter -> canonical path -> trace gate -> fixtures/tests/docs.

## Change Focus

- primary owner: `run-protocol` trace/evidence
- seam: protocol
- bounded question: can the CLI read the session evidence it needs without
  guessing an unsupported DSH generation or a prose string?
- adjacent contracts: `host-boundary` (session/event receipt), `run-gates`
  (trace gate)
- evidence seam: a multi-frame zstd fixture and a v5-only directory
- not in scope: log writes, new events, a DSH format migration
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run-protocol/spec.md`
- discovery entry: `bsim check --gate trace` / `bsim trace` / `bsim publish`
- earliest capture layer: `session-log.mjs`

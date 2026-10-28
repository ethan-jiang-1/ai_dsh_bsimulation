# Design

## Context

The adapter reads a generation file (JSONL or multi-frame zstd), splits lines,
and parses events. The summary needs counters and the last text; the timeline
needs the last N rows; publish needs one matching event. None needs the whole
event array, yet all three built one.

## Goals / Non-Goals

- Goal: memory bounded by the largest event, not the log.
- Goal: identical results for existing logs, plus frame-split lines now parse.
- Non-goal: streaming the compressed buffer frame by frame (it is smaller).

## Decisions

- **Chunked read with `StringDecoder`.** 1 MiB chunks, decoder handles a
  multi-byte code point split at a chunk boundary; `carry` holds the partial line.
- **Frame-by-frame zstd feed.** `scanFrames` already locates frames; each frame
  is decompressed and fed, so the decompressed text is never concatenated.
- **Visitor may stop.** `forEachSessionEvent` sets `stopped` and returns before
  reading further chunks/frames; `findSessionEvent` uses it.
- **Summary text is capped at 1 MiB.** `systemText`/`assistantText` exist for
  "is there one / what was the last one"; a long transcript does not need the
  full history in memory.
- **Keep the materializing helpers.** `readEvents`/`readSessionText` are used by
  fixtures and tests; documenting the difference avoids a false promise.

## Alternatives

- **Async `readline`.** Rejected: the CLI and gates are synchronous; converting
  the call chain would ripple through `runGate` and every command.
- **Cap the log size and fail.** Rejected: the user asked for a fix, and a cap
  only converts an OOM into a refusal.
- **Worker thread.** Rejected: complexity and lifecycle for a bounded win.

## Risks / Trade-offs

- [A line larger than 1 MiB] → The carry grows to the line size; memory is still
  bounded by the largest event, and the test covers a 1.5 MiB line.
- [A frame boundary inside a JSON string] → The carry joins the halves; covered
  by the frame-split test.
- [A truncated final line] → The final feed parses it or counts it skipped, as
  before.

## Migration Plan

None. The log is read, never rewritten; the summary shape is unchanged.

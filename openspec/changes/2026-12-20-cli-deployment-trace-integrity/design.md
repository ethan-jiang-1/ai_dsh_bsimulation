# Design

## Context

- Checked rejected: R-019/R-021/R-024/R-027/R-028; restores existing platform/deployment, evidence, legacy compatibility and lifecycle contracts. No host patch, no vendor change, no state schema writer change.
- Cluster G is Round 1 C9: CLI input, profile patch boundaries, isolated deployment, trace/session projection, and version/navigation boundaries.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-851 | valued flag followed by `--help` or unknown `--bogus` | value swallowed; CLI writes feedback with help text | `tests/lib/run/round1-cli-deployment-trace.e2e.ts` :: CLI flags refuse help-like values instead of swallowing them |
| BUG-852 | bare `-` sibling, blank/comment row, reordered keys, single-quote `''`, nested `config.disabled`, symlinked profile dir | sibling row/comment destroyed; uninstall 0 removed; YAML misread; write escapes symlink | `tests/lib/run/round1-cli-deployment-trace.e2e.ts` :: profile patch preserves sibling rows and comments while refusing symlink ancestry |
| BUG-853 | workspace in `$DSH_HOME/bad-ws` or real `~/.dsh`; failed setup before pack validation | doctor PASS; setup leaves home/profile | `tests/lib/run/round1-cli-deployment-trace.e2e.ts` :: doctor rejects every DSH-home workspace and failed setup leaves no home or profile |
| BUG-854 | frozen summary cwd; `/private/tmp/my-dsh-home`; 22 check rows | host cwd leak; substring mangled path; table header sliced to zero tables | `tests/lib/run/round1-cli-deployment-trace.e2e.ts` :: trace summary, portable path prefixes, and rendered TRACE tables stay sound |
| BUG-855 | first shallow header then lead tools; 4-byte bad zstd; missing session | `checkTrace` false; uncaught zstd framing; duplicate unreadable smell | `tests/lib/run/round1-cli-deployment-trace.e2e.ts` :: session summary takes the latest request header and corrupt zstd yields one unreadable smell |
| BUG-856 | v8 reviewed phase; v99 record with no state version; legacy question; `.archive`; missing dsh | nav adds brief; migrate accepts/launders and wipes question; adopt copies hidden dir; uncaught child error | `tests/lib/run/round1-cli-deployment-trace.e2e.ts` :: v8 navigation matches its phase gates; migration, adopt, and missing start nest fail closed |

## Goals / Non-Goals

- Goal: every boundary input in the C9 cluster ends in a bounded, structured result; user-owned profile files stay untouched; exported trace/summary is portable and parseable; compatibility gates use the state's schema.
- Non-Goal: no new CLI flag semantics beyond rejecting flag-like values for valued flags; no new schema, no network, no vendor edits, no deletion of user homes on successful paths.

## Decisions

1. **Value flags stop at any `--` token, with one declared free-text exception** — `parseCommand` treats any next token beginning `--` as flag-like and throws missing-value, except `feedback --text` which declares `allowFlagLike` and keeps the existing explicit test contract that `--foo`/`--help` are literal feedback text. `isHelpRequest` only skips a value when it cannot itself be a help/unknown flag and honors that same exception, so help arrives at the help path for normal valued flags without command execution. A known next flag (for example `--text --route`) is still refused as a missing value.
2. **Profile patch is a block sequence, not line slicing** — `splitRows` starts a block for bare `-` as well as `- text`; block fields are read at the block's base indent (so nested `config.disabled` is not top-level disabled), `documentsDirectory` is still read from nested config; `stripScalar` implements YAML single-quote doubling; trailing blank/comment lines are separated as trivia and preserved when a block is removed. `writeProfilePatch` lstat-walks the leaf/profile/profiles/home components and refuses a symlink before writing.
3. **Deployment boundaries are errors** — `doctor` checks `dshHomeRoots()` plus the explicit home and adds `workspace-in-home` as an error (no longer warning). `executeSetup` wraps the inner setup; on throw it removes a profile/home it created in this call (pre-state captured before), leaving recovered existing paths alone.
4. **Trace paths anchor at path boundaries; tables reconstruct the header** — `portableCaseText` uses a boundary-aware regex per root so `/private/tmp/...` does not match `/tmp/...`; frozen summary cwd/workingDirectory become workspace-relative (`.` for workspace) and whole JSON is portable-text scrubbed; `tableRows` prepends the header and a markdown delimiter then slices only body rows.
5. **Latest header wins; bad logs degrade once** — every event with a `tools` candidate overwrites `tools` (latest request/header), so the second lead header yields the required six tool names; `loadBucketTree` catches lead read errors and returns a null lead, which produces exactly one `unreadable-session` smell after removing the duplicated block.
6. **Version-aware navigation and fail-closed lifecycle edges** — every navigation and structure-gate `phaseGates` call passes `state.run_schema_version` so v8 CURRENT.md and the expected Gate line both omit the v12 brief gate; migrate checks `declaredRecordVersion` (rejects v99) and reads the raw `Decision question` section to retain the source question; adopt rejects `.`/`_` source basenames; `start` attaches a child `error` listener, prints `bsim: start failed`, sets exit code 1 and resolves so the CLI exits cleanly.

## Alternatives

- Promote to openspec/rejected/: no (restores existing CLI/deployment/evidence/legacy contracts)
- Not chosen: regex-only patches to profile rows (the bare `-`, quote, and nested-field cases share a parsing structure); a block scanner with indentation context is smaller than importing a YAML library into a zero-dependency pack. Not chosen: returning exit 2 by throwing from `start` after spawn; an attached `error` handler is needed for Node's async ENOENT event.
- Not chosen: warning-only doctor; the isolation boundary is now a hard error, matching `workspace` containment rules.

## Risks / Trade-offs

- Profile patch scanner is deliberately small and only supports block style; existing flow array still fails closed as unsupported. Valid legacy rows with new counts/values must still match the remove predicate after trailing trivia trimming.
- Doctor will now exit 1 for a workspace under any `$HOME/.dsh` even when `--home` is a different isolated home; that is the intended isolation rule.
- Frozen summary cwd/workingDirectory are now relative to workspace; existing consumers use live `traceFacts.summary` for canonicality checks and frozen summary only for stale/missing-log projection.
- `start` missing binary now returns exit 1 with a concise message instead of Node's unhandled error stack.

## Migration Plan

none

## Open Questions

none

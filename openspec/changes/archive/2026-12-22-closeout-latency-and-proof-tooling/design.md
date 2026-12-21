# Design

## Context

- Checked rejected: `openspec/rejected/repo.md` R-030 (no big-bang strict change), R-049 (do not split changes by file), R-052 (public-seam proof), R-053 (no baseline relaxation), R-057 (no hardcoded gate arrays). None blocks this change; no new rejected route.
- Tooling-only: the bug-card proof runner, the card evidence reader, and a method doc. No product code and no spec delta.

## Goals / Non-Goals

- Goal: `--batch` proves N cards with one worktree and one Vitest instance, keeping the single-card result shape and per-card RED→GREEN output.
- Goal: a `-t` title argument may begin with `--`; `redGreenEvidence` preserves a trailing blank context line.
- Goal: write the round's closeout defaults into `openspec/methods/bug-fix.md`.
- Non-Goal: change single-card proof semantics, add a gate to pre-push, touch `vendor/dsh`, or add a dependency.

## Decisions

### Batch reuses one worktree and one Vitest instance

- Validate every card with the same validation the single path uses (status, permanent regression, patch fences, touched paths clean) before creating anything.
- `git worktree add --detach <tmp> HEAD` once.
- `startVitest('test', files, { root: worktree, watch: true, testNamePattern: allTitles })` once; its initial clean-state run is every card's GREEN. Call `vitest.watcher.unregisterWatcher()` so only explicit runs happen (watch mode would otherwise rerun on our patch/reset writes).
- Per card: `git apply` its own reverse patch; `vitest.invalidateFile(...)` each touched path (invalidation is otherwise only driven by the watcher's file events); `setGlobalTestNamePattern(escapeRegex(title))`; `runTestFiles([file])`; read `vitest.state.getFiles()` → a failed named test is RED. Reset with `git checkout -- <touched>` (not `git apply -R`), `git clean -fd -- <touched>` for files the reverse patch created, and invalidate again.
- The batch `process.chdir(worktree)`s for the duration (restored in `finally`) so a test that reads `process.cwd()` sees the reverted tree exactly as the single-card spawn does; Vitest also matches its file filters against cwd.
- After the loop: set the union pattern, run the files once more, and require every named test green (the reset check).
- Results come from Vitest's structured task state (`pass`/`fail`), matched with the same escaped-title regex as `-t` against suite names plus the test name. The CLI prints the existing per-card lines.
- Vitest's reporter sets `process.exitCode=1` on each RED run and never clears it when a later run passes; the CLI success path resets it to 0.
- Batch accepts only `vitest` runners; a dom-replay card is rejected with a message to run it singly.
- Logger output is swallowed via the VitestOptions stdout/stderr `Writable` sink; errors come from state or the thrown exception, not from output text.

### Why per-card state rather than one union state

Applying all reverse patches at once is not an option: of the 46 Round 3 patches, 23 fail to apply sequentially in a fresh worktree, and a 3-way merge still leaves unresolved conflicts. A union RED would also not attribute a failure to this card's own patch. Resetting one worktree per card keeps the existing per-card evidence exactly.

### `--testNamePattern=` as one argv token

`selectRunner` changes `['-t', pattern]` to `` [`--testNamePattern=${pattern}`] ``. Option parsing never sees the title as an option; the escaped regex value is unchanged. Titles starting with `--` work without a rename.

### The reader strips newline padding, not whitespace

`redGreenEvidence` used to `trim()` the captured fenced diff. A unified diff's blank context line is a single space; when it is the last line of the hunk, trim removes it and `git apply` rejects the truncated patch as corrupt. Now only leading/trailing `\n` runs are removed: padding outside the diff is gone, whitespace inside it is preserved. Existing cards (no trailing whitespace) parse identically.

## Alternatives

- One shared worktree but one `vitest run` CLI per card: saves only `worktree add` and still pays 46 process startups — rejected; the issue asks for one Vitest instance.
- Union of all reverse patches in one worktree with one vitest run: cheaper still, but 23/46 Round 3 patches conflict sequentially, and RED would no longer be attributable to the card's own patch — rejected (weaker evidence).
- Only make `reverse-patch` default to `-U1`: hides the reader defect and does not repair patches already in cards — rejected; the reader is fixed with a `-U3` blank-context regression test.
- Add a new pre-push gate for batch/sample policy: rejected; the round contract is a documented default, not a new gate.
- Add a new ledger/registry: rejected; no second tracker (R-049/R-057).
- Promote to openspec/rejected/: no (local tooling and doc default; no durable rejected route)

## Risks / Trade-offs

- The batch driver uses Vitest's advanced programmatic API (`startVitest`, `state.getFiles`, `runTestFiles`, `setGlobalTestNamePattern`, `invalidateFile`) from the pinned 4.1.12. Tests exercise the real API; an upgrade that breaks the driving contract will fail them.
- Watch mode plus explicit invalidation must keep the per-file state fresh. The regression test switches two cards over the same file, and the final clean pass re-validates every card.
- A batch records a failure per card, continues to the next card, and reports all failures. A clean-baseline failure blocks that card's RED (already failed).
- Batch does not support dom-replay; that runner keeps its single-card path.

## Migration Plan

- none: no persisted format, profile, or spec identity moves. The single-card path and its output are unchanged.

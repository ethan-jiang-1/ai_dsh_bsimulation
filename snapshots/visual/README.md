# Visual snapshots — where a page-contract freeze goes

This directory is the tracked home for one kind of evidence: a screenshot of
the real page, frozen because the **page contract changed**. It is not a
regression gate and not a photo album — nothing asserts on these files, and
no screenshot belongs here just because one was taken.

## Entry bar

Freeze a PNG here only when all three hold:

1. **The page contract changed** — a slot, a panel, a document view, or the
   composer's shape is deliberately different, and a future reader needs to see
   what "before" and "after" meant.
2. **The diff was reviewed** by the person who froze it, against the page, the
   same review a `session/` refresh gets (`../AGENTS.md`).
3. **The README entry names what it proves and what it does not** — the
   profile, the dev home, the capture probe, the observed state, and the
   limits. A capture taken before `tools/dev/vendor-build.sh` existed, on a
   retired port, through a retired probe, proves rendering on that date only.

The current dev default is port 3132 (`tools/dev/gui.sh`). For a screenshot of
a **completed turn**, use `probes/e2e/session.mjs`; it writes
`runtime/e2e/turn.png` plus a JSON report and does not touch this directory.
Copy a result here only when the entry bar above is met.

## Why this is empty

Until 2026-11-30 this directory held two 2026-10-22 captures (`dev-gui-3110`,
`e2e-turn`) taken on the retired port 3110 through the retired CDP page probe
before `tools/dev/vendor-build.sh` existed. Neither was referenced by a live
document and neither proved anything the current probes cannot; they were
removed. The real page gates are model-free: `probes/e2e/dom-replay.mjs`
(single-Chrome narrow-pane zero overflow + settings effect) and
`probes/e2e/dsh-page.mjs` (on demand).

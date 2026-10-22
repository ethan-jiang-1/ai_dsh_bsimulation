# 40 — Cockpit (deferred to P5)

> Read when: you are planning client work; the surface is deferred.

No custom UI in the P0 framework. The product starts with:

- generic tool cards for `bsim` calls;
- `present` for the decision brief;
- the DSH Web session and `ui-agent-team` for team visibility.

When the core run is proven, add one right-sidebar tab with:

- phase track and current blocking question;
- Basis table (B-* rows, gaps, materiality);
- scenario matrix;
- panel consensus/dissent;
- HITL pending banner;
- link to `FINAL.md`.

Rules: read-only projection over the run bundle; never write files; "let the
Lead adjust" sends a `session/prompt`. The panel does not duplicate the Team task
board.

## See also

- The deferred UI work: [client-cockpit issue](../../_backlog/issues/2026-10-22-client-cockpit.md)
- The run it would show: [50-run-state](50-run-state.md)

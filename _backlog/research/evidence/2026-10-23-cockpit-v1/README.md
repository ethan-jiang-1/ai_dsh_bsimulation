> Screenshots in this note are local-only and not committed; the
> measurements are the durable record.

# Cockpit v1 evidence — 2026-10-23

Captured from a real dev Web profile (`runtime/harness-home`, linked pack) at
`127.0.0.1:3151`, workspace `runs/sample-3`, one short model turn to create
the session.

- `start.png` — right-sidebar Start page with the `BizSim Cockpit` capsule.
- `cockpit-pending.png` — reviewed run: phase/status/schema/Basis gap count,
  scenario names, panel consensus/dissent, pending `candidate_disposition`.
- `cockpit-final.png` — after H2 adopt and a FINAL: pending HITL `none`,
  `Open FINAL.md`.
- `final-raw.png` — `/bizsim/final` returns raw Markdown.

These are v1 evidence for the [Cockpit v2 issue](../../../_archive/issues/2026-10-23-cockpit-v2-decision-surface.md):
the page is a run-state monitor, not a decision surface. The screenshots are
runtime artifacts; the run and dev home are not committed.

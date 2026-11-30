# runtime — local dev home and scratch (gitignored)

Everything here is local. Only this README is tracked.

| Path | What | Keep? |
|---|---|---|
| `harness-home/` | `DSH_HOME` for this repo; profiles, sessions, credentials | keep |
| `default-bsim-workspace/` | default dev workspace (`tools/dev/gui.sh`); product runs land in its `runs/` | keep |
| `e2e/` | output of `probes/e2e/session.mjs` (`turn.png`, `report.json`); `e2e/chrome/` is the probe profile and is regenerated | disposable |
| `e2e-fixtures/` | source run set for `probes/e2e/journey.mjs --fixtures`; create locally | keep while journeys are in use |
| `evidence-local/` | local-only screenshots and moved originals cited by evidence notes | keep local |
| `archive/` | retired local data moved out of tracked paths (for example the old repo-root run set) | keep local |
| `live-closeout-20261025/` | observed 2026-10-25 release closeout; `e2e.png` is cited by `docs/evaluation.md` | keep while cited |
| `t004-20261026/` | current T-004 run bundle and `drive.mjs` | keep while active |
| `scratch/` | one-off probe scripts, by month | delete when the task closes |
| `sim-*/` | dated release simulation reports and logs | keep until the release decision |
| `logs/` | dev Web server log and pid | disposable |
| `smoke-workspace/` | smoke runs and the pnpm store | disposable |

Never point `DSH_HOME` at `~/.dsh` while developing this pack.

A cleanup is safe when no probe is running: delete `e2e/chrome/`, `logs/`, the
current `scratch/` month, and any closeout run no note cites. Keep
`harness-home/` and anything `evidence-local/` or a tracked note points at.
History-rewrite clones and their backup bundles do not belong here once the
rewrite has landed.

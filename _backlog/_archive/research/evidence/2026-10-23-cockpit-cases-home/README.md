> Screenshots in this note are local-only and not committed; the
> measurements are the durable record.

# Cases home live check — 2026-10-23

Evidence for change `2026-10-23-cockpit-cases-home` (T-013).

## Environment

- Dev Web GUI `127.0.0.1:3135`, `DSH_HOME=runtime/harness-home`, Chinese default.
- Chrome CDP `127.0.0.1:9226`, 1280x900.
- New blank session on the Start page; right sidebar opened; the Start guide
  shows both `BizSim Cockpit` and `BizSim Cases` capsules.

## Results

- Guide: `cases-guide-1280.png` — both capsules.
- Cases page: `cases-list-1280.png` — `案件`; two
  registered run workspaces:
  - `sample-4`: phase `已评审`, readiness `有已记录的缺口`, Open;
  - `sample-3`: phase `已评审`, readiness `旧版`, Open;
  - `另有工作区不是案件: 9` (registered workspaces without a run bundle).
- Open: `cases-open-1280.png` — a new `BizSim Lead`
  session opened at `sample-4` (Start page with the case workspace).
- 0 console errors.

## Boundaries

- The page lists the DSH **workspace registry** rows that are run bundles; it
  never scans `runs/`. A new case directory must be registered in DSH (or opened
  once so the host registers it) before it appears. `case-acme-ai-cost` was
  created after the workspace snapshot and is not listed yet; this is the
  intended no-root-scan trade-off, not a route failure.
- The page's `刷新` re-posts the current registered paths. It does not scan a
  root or refresh the DSH workspace catalog.
- The second guide entry changes the blank-session right-sidebar Start state to
  the guide (both capsules) instead of auto-seeding the cockpit. The cockpit
  page/projection/view are unchanged; the cockpit is one click away.
- Not run: 390/dark/mobile cases-home matrix, 50-workspace stress; the route
  bound is covered keylessly.
- No vendor edit, no `runs/` write, no second state writer.

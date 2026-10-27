# Design

## Context

The P3a spike proved the real page path: `bsim setup` temp home, synthetic case,
sanitized audit-session log/cache, workspace store, and `page-replay`. The page
locale is Chinese; the sidebar button is `搜索会话`, so the old probe never
opened the session list and reported an empty sidebar. The fixture's cache also
needs `rows.workingDirectory` rewritten, not only `identity.cwd`.

## Goals / Non-Goals

- Goals: reproducible real DSH Decision page; no model/credentials; report/PNG;
  optional CI; keep P3b.
- Non-goals: full DSH slot/layout coverage, model turn, real BP, default keyless
  suite inclusion.

## Decisions

- Use a sanitized session log/cache from a trivial audit session; runtime
  rewrites id/cwd/title and `workingDirectory`.
- Build the case with `tests/helpers/run.mjs` (synthetic brief/FINAL); no tracked
  customer data.
- `page-replay` matches both locale labels and closes the CDP websocket; gate
  invokes it and asserts `surface=document` + expected Chinese recommendation.
- CI job is `workflow_dispatch` only; npm dsh/Chrome are not keyless deps.

## Alternatives

- Commit a dev-home session cache: rejected; it contains machine paths/business
  text and is not portable.
- Model turn in the gate: rejected; adds provider cost and is not no-model.
- Keep P3b only: rejected; P3a is now reproducible after the aria fix.

## Risks / Trade-offs

- [Host cache/log format drift] → fixture is pinned to the tested dsh version;
  gate fails loudly and the fixture is regenerated.
- [Chrome/dsh availability] → manual/CI job with `--dsh-bin`; not keyless.
- [Chinese locale only] → gate asserts the Chinese recommendation; document it.

## Migration Plan

none: test/tooling only.

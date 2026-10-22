# checks — development gates

| Dir | Role |
|---|---|
| `verify/` | aggregate L0 entry (`pnpm verify`) |
| `gates/` | root, vendor, pack, workspace, process, dev-isolation, host-boundary, docs-links, openspec |
| `audit/` | run-bundle audit (`runs.mjs`), backlog report (`backlog.mjs`), archived-change closeout (`archive.mjs`) |
| `openspec/` | change scaffolder (`pnpm openspec:new`) |
| `verify/openspec.mjs` | the bridge gate alone (`pnpm openspec:check`) |

Real-entry L1/L2 smokes are not implemented; use `probes/` and
[docs/evaluation.md](../docs/evaluation.md) for those faces.

A gate must be able to go red. If a new gate has never caught a violation, it is
decorative. Reports list only checks actually run.

The OpenSpec CLI is a pinned devDependency: `pnpm install` provides
`node_modules/.bin/openspec`, and the gate prefers it over a global install.

The eight structural gates have negative tests in
`tests/checks/repo-gates.test.mjs` (one seeded violation each). The `openspec`
gate runs `openspec validate --all --strict` and the change/card shape checks in
`checks/gates/openspec.mjs`; its negative tests live in
`tests/checks/openspec-flow.test.mjs`. Only a version mismatch is a warning;
a missing CLI, a red validate, or a malformed change/card is an error.

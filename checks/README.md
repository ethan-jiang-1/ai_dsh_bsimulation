# checks — development gates

| Dir | Role |
|---|---|
| `verify/` | aggregate L0 entry (`pnpm verify`) |
| `gates/` | root, vendor, pack, workspace, process, dev-isolation, hygiene, host-boundary, docs-links, release, openspec |
| `audit/` | run-bundle audit (`runs.mjs`), backlog report (`backlog.mjs`), archived-change closeout (`archive.mjs`) |
| `openspec/` | change scaffolder (`pnpm openspec:new`), archive wrapper (`pnpm openspec:archive`), and archive index (`pnpm openspec:index`) |
| `verify/openspec.mjs` | the bridge gate alone (`pnpm openspec:check`) |

Real-entry L1/L2 smokes are not implemented; use `probes/` and
[docs/evaluation.md](../docs/evaluation.md) for those faces.

A gate must be able to go red. If a new gate has never caught a violation, it is
decorative. Reports list only checks actually run.

The OpenSpec CLI is a pinned devDependency: `pnpm install` provides
`node_modules/.bin/openspec`, and the gate prefers it over a global install.

The structural gates have negative tests in
`tests/checks/repo-gates.test.mjs`; the process gate has a two-way test for the
Step 2 capability table. The `hygiene` gate rejects tracked local runtime,
build, evidence, and home-path content (see
[docs/guides/64-repo-hygiene.md](../docs/guides/64-repo-hygiene.md)). The
`release` gate keeps the root and pack versions equal and every version-like
tag aligned with both (see
[docs/guides/65-release.md](../docs/guides/65-release.md)). The `openspec` gate runs
`openspec schema validate bizsim`, `openspec validate --all --strict`, and the
change/card shape checks in `checks/gates/openspec.mjs`; its negative tests live
in `tests/checks/openspec-flow.test.mjs`, and the archive-index checker has its
own tests in `tests/checks/archive-index.test.mjs`. Only a version mismatch is a
warning; a missing CLI, a red schema, a red validate, or a malformed change/card
is an error.

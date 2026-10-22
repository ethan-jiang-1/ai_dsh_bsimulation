# checks — development gates

| Dir | Role |
|---|---|
| `verify/` | aggregate L0 entry (`pnpm verify`) |
| `gates/` | root, vendor, pack, workspace, process, host-boundary, docs-links, OpenSpec version (advisory) |
| `audit/` | run-bundle audit (`node checks/audit/runs.mjs [--strict]`) |

Real-entry L1/L2 smokes are not implemented; use `probes/` and
[docs/evaluation.md](../docs/evaluation.md) for those faces.

A gate must be able to go red. If a new gate has never caught a violation, it is
decorative. Reports list only checks actually run.

The eight structural gates have negative tests in
`tests/contracts/repo-gates.test.mjs` (one seeded violation each). The OpenSpec
version probe is advisory: it emits warnings, never errors, so it cannot go red
and must not be counted as a gate.

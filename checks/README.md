# checks — development gates

| Dir | Role |
|---|---|
| `verify/` | aggregate L0 entry (`pnpm verify`) |
| `gates/` | root, vendor, pack, workspace, process, host-boundary, docs-links, OpenSpec version |
| `smoke/` | L1/L2 real-entry checks (P1/P6; not yet implemented) |
| `audit/` | run-bundle audits (later) |
| `lib/` | shared check helpers |

A gate must be able to go red. If a new gate has never caught a violation, it is
decorative. Reports list only checks actually run.

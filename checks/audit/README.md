# Run-bundle audit

```sh
node checks/audit/runs.mjs           # report, exit 0
node checks/audit/runs.mjs --strict  # exit 1 on an invalid bundle or state
```

Read-only. It classifies every directory under `runs/` (skipping `_*`):

- **bundle** — has a `state.json` that parses; the structure gate runs.
- **invalid** — `state.json` exists but does not parse or misses a required field.
- **workspace** — no `state.json`; a probe/session workspace, not a run bundle.

`--strict` exits non-zero when a bundle fails structure or a state is invalid.
It is not part of `pnpm verify`: `runs/` is gitignored product data, not a
repository gate.

Planned beyond the structure gate: Basis completeness, scenario coverage, panel
independence, PEV input isolation, and FINAL provenance.

# analyze — read-only reports over repository artifacts

> 面：show（默认只出报表；`--strict` 才裁决）。这是 probes 的数据源域：读仓库产物，不起活组合。规则 = [surface-contract](../../docs/surface-contract.md)。

Three reports — `runs.mjs`, `backlog.mjs`, `archive.mjs`. None is a registered
gate and none is scheduled by `pnpm test`, but the `openspec` gate calls
`auditArchive` from `archive.mjs`, so an incomplete archive record can make
`pnpm verify` red. The CLI forms still exit 0 unless their `--strict` form is
asked for a defect; `backlog.mjs` is a report either way.

## Run bundles

```sh
node probes/analyze/runs.mjs           # report, exit 0
node probes/analyze/runs.mjs --strict  # exit 1 on an invalid bundle or state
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

## Backlog intake

```sh
node probes/analyze/backlog.mjs         # human report
node probes/analyze/backlog.mjs --json  # machine report
```

`pnpm backlog:status` runs the same script. It lists live issues/bugs with the
next action, active triggers, and in-flight changes. It reports shape; the
`openspec` gate is the authority on whether a card or change is legal.

## Archived changes

```sh
node probes/analyze/archive.mjs           # report, exit 0
node probes/analyze/archive.mjs --strict  # exit 1 on an incomplete record
```

`pnpm openspec:audit` runs the same script. It checks every directory under
`openspec/changes/archive/` for open task boxes and the four-field Delivery
Record (`外部行为`, `影响面`, `实际跑了什么`, `未执行的检查`). This is an
audit of history, not a re-grade: an archived change is never edited to make the
report green.

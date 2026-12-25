# analyze — read-only reports over repository artifacts

> 面：show（默认只出报表；`--strict` 才裁决）。这是 probes 的数据源域：读仓库产物，不起活组合。规则 = [surfaces](../../docs/engineering/surfaces.md)。

Read-only reports over repository artifacts — `runs.ts`, `trajectory.ts`, `closeout.ts`, `backlog.ts`, `backlog-history.ts`, `openspec-history.ts`, `archive.ts`, `rejected.ts`, `escape-rate.ts`, `defect-class.ts`, `rule-enforcement.ts`, `surface-audit.ts`, `dev-incident.ts`, plus the shared `cli-io.ts` EPIPE listener. None
is a registered gate and none is scheduled by `pnpm test`, but the `openspec`
gate calls `auditArchive` from `archive.ts`, so an incomplete archive record
can make `pnpm verify` red. The CLI forms still exit 0 unless their `--strict`
form is asked for a defect; `backlog.ts`, `rejected.ts`, `escape-rate.ts`, and `surface-audit.ts` are read-only reports.

## Multi-role trajectory diagnosis

```sh
# Local run bundle (scans only the Lead's workspace bucket under $DSH_HOME/sessions)
DSH_HOME="$PWD/runtime/harness-home" pnpm probe:trajectory -- --run <runDir> [--json] [--strict]

# DSH native `/export` ZIP archive (Lead + descendants; works without DSH_HOME)
pnpm probe:trajectory -- --zip <dsh-session-*.zip> [--json] [--strict]
```

Read-only (`show` surface). Reconstructs the Lead + subagent tree (`analyst`,
`critic`, `panelist`, `validator`), computes per-role and total turns/steps/
timing/usage, flags BizSim diagnostic smells (Lead editing `VALIDATE.md` or
`panel/verdicts/*.json`, `bash sleep` polling, `node_modules/` fishing, temp-dir
writes, subagent tool-contract mismatch, `FS_NOT_OBSERVED` rewrite waste,
consecutive `logs/checks.md` gate failures), checks raw-log vs
`logs/session-summary.json` vs Cockpit projection consistency, and correlates
time-windowed `$DSH_HOME/logs/bizsim-host.jsonl` host events. `--strict` exits 1
when smells or consistency mismatches are found.

## Run bundles

```sh
node probes/analyze/runs.ts           # report, exit 0
node probes/analyze/runs.ts --strict  # exit 1 on an invalid bundle or state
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
node probes/analyze/backlog.ts         # human report
node probes/analyze/backlog.ts --json  # machine report
```

`pnpm backlog:status` runs the same script. It lists live issues/bugs with the
next action, active triggers, and in-flight changes. It reports shape; the
`openspec` gate is the authority on whether a card or change is legal.

## Archived changes

```sh
node probes/analyze/archive.ts           # report, exit 0
node probes/analyze/archive.ts --strict  # exit 1 on an incomplete record
```

`pnpm openspec:audit` runs the same script. It checks every directory under
`openspec/changes/archive/` for open task boxes and the four-field Delivery
Record (`外部行为`, `影响面`, `实际跑了什么`, `未执行的检查`). This is an
audit of history, not a re-grade: an archived change is never edited to make the
report green.

## Rejected guardrails and linked triggers

```sh
pnpm openspec:rejected -- --domain cockpit
pnpm openspec:rejected -- --seam gate --json
pnpm openspec:rejected -- --cap agent/orchestration
```

Read-only (`show` surface). Queries active `R-NNN` guardrails from
`openspec/rejected/<domain>.md` (reusing `checks/gates/rejected.ts` as the
sole parser) and joins active `T-NNN` rows cited from `openspec/triggers.md`.
`tools/openspec/new-change.ts` also calls `queryRejected` to print a compact
domain briefing when scaffolding a change. Exits 0 on valid queries and 2 on
invalid CLI arguments or unknown domain/seam names.

## Defect escape attribution

```sh
pnpm probe:escape-rate -- [--days 30] [--families] [--json]
```

Read-only (`show` surface). Scans `_backlog/_archive/bugs/` and live
`_backlog/bugs/` to report total denominator, severity share, `本该红的检查`
coverage, escaped barriers, and `- 永久回归:` lane distribution across all
history and the recent window. `--families` prints the **defect classes**,
resolved through the same reader the `openspec` gate and `backlog:move` use
(`tools/backlog/defect-class.ts`): the committed `defect-families.json`
registry first, then card frontmatter. The registry is the authority — it holds
both the class rows (`label`/`owner`/`asset`/`status`) and the historical
`bugs` mapping that keeps frozen archived cards unedited (R-050). Always exits 0
unless CLI arguments are invalid. A class known only from card frontmatter shows
up as a bare `status=live owner=-` row, which is exactly the state the class gate
now refuses on a live card. The frozen cold rollup `_backlog/_archive/escape-stats.json`
(records pruned before the class ledger existed) still carries its old wave-scoped
and bare family names — those are historical aggregates, not live cards, and are
not re-keyed.

## Defect-class recurrence

```sh
pnpm probe:defect-class -- [--card <card-id>] [--slug <slug>] [--json]
```

Read-only (`show` surface). Resolves every live and archived bug card to its
**defect class** through `tools/backlog/defect-class.ts` — the committed
`defect-families.json` registry first, then card frontmatter — and reports each
class's cards, the distinct `opened` dates it recurred on (its **rounds**), and
the assets defending it. `--card` is the form a bug card cites: it prints the
round ordinal the card's `## 修复编组` must declare, so the declared number is
read from the ledger instead of believed. The class key is wave-free and
mechanism-named; the old `family` value was wave-scoped (42 of 44 distinct
values carried a `round<N>-` prefix), which is why no named family ever spanned
two dates. Frozen archived cards are never rewritten (R-050): their class
comes from the registry's `bugs` mapping. `count` is the cards still on disk;
`allTimeCount` adds the same-slug cold rollup of pruned cards, so it matches
`probe:escape-rate`'s all-time family count where the slug survived; older
wave-scoped cold buckets remain separate historical aggregates. Always exits 0
unless CLI arguments are invalid or the named card/slug is missing (exit 2).

## Model surface and KV-Cache hygiene

```sh
pnpm probe:surface-audit -- [--json] [--threshold-bytes 4096]
```

Read-only (`show` surface). Reads `snapshots/surface/assembled.json`, root
`AGENTS.md`, `packages/bizsim-pack/{presets,scaffold}/`, and DSH base bundle
config (`spill-policy` / `tool-result-pruner`) to flag `>4KB` hotspots and
KV-Cache prefix invalidation risks. Always exits 0 unless CLI flags are invalid.

## Dev live incident snapshot

```sh
pnpm probe:dev-incident -- [--json] [--strict] [--with-inspector] [--with-network] [--window-min 15]
```

Read-only (`show` surface). Reuses `tools/dev/lib/dev-instance.ts` to correlate
`runtime/gui.state`, live processes (separating `recorded` vs `ghosts`), active
`$DSH_HOME/sessions/**/session.lock` holders/conflicts, recent sessions, and
redacted alerts from `runtime/gui.log`, `startup-*.log`, and `bizsim-host.jsonl`
(plus fail-soft `--with-inspector` / `--with-network` snapshots when active).
Exits `0` by default (`--strict` exits `1` when findings exist; global DSH home or
invalid flags exit `2`; missing `lsof` reports explicit `degraded: true`).

## Backlog cold history lookup

```sh
pnpm backlog:history <id> [--pool bugs|issues|research] [--file <rel>] [--list] [--json]
```

Read-only (`show` surface). Resolves an active or hot-archived backlog card
first, then falls back to `_backlog/_archive/ledger.json` `epochs[]` to read
pruned cards or research threads from their recorded `parentSha` via Git history
(`git show <parentSha>:<path>`). Exits `0` on hit, `1` when missing or when a
shallow clone lacks the epoch commit, and `2` on invalid CLI arguments. Note
that `escape-rate.ts` reads the separated cold snapshot `_backlog/_archive/escape-stats.json`.

## Closeout telemetry and soft budgets

```sh
pnpm probe:closeout -- [--days 14] [--json] [--strict]
```

Read-only (`show` surface, `R-051`). Reads `runtime/reports/closeout/history.jsonl`,
the latest full `runtime/reports/verify/*.json` (`skipped.length === 0`),
`runtime/reports/test/junit.xml` (`.spec.ts`/`.spec.tsx` suites), and recent git
commit history to report closeout wall-clock median/max, receipt hit rate,
`verify` duration vs `25s` soft budget, slow `.spec.ts` suites vs `15s` soft
budget, and pure meta/docs commit ratio. Exits `0` by default; exits `1` only
under `--strict` when a soft budget breaches (`2` on invalid CLI flags).

## OpenSpec cold history lookup

```sh
pnpm openspec:history <id> [--file <rel>] [--list] [--json]
```

Read-only (`show` surface). Resolves an active or hot-archived OpenSpec change
first, then falls back to `openspec/changes/archive/ledger.json` `prunedChanges`
and `epochs[]` to read sealed change artifacts from their recorded `parentSha`
via Git history (`git show <parentSha>:<path>`). Exits `0` on hit, `1` when
missing or when a shallow clone lacks the epoch commit, and `2` on invalid CLI
arguments.

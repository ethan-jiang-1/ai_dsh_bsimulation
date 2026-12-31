# openspec/ — contract and change ledger

Authoritative for current behavior and pending changes (`_backlog` is intent; code is delivery). One change channel; shapes live in `schemas/bizsim/templates/` + `pnpm openspec:check` (`config.yaml` is CLI input plus `skillsScope`, not the manual).

## What lives here

| Path | Holds |
|---|---|
| `specs/<capability>/spec.md` | current behavior (flat or `<domain>/<capability>`); only archive writes |
| `rejected/<domain>.md` | evaluated rejected routes, forbidden seams, concrete failure reasons, and reopen conditions (`R-NNN`); [constitution](rejected/README.md) |
| `triggers.md` | deferred/undecided scope with observable reopen signals (`T-NNN`) |
| `changes/<id>/` | pending: proposal, design, tasks, delta, `.openspec.yaml` |
| `changes/archive/` | history: read `STATUS.md` first; hot window + `ledger.json` + generated `INDEX.md` |
| `schemas/bizsim/` | project schema and templates |
| `CAPABILITIES.md` | the capability catalog and the choose/create procedure; navigation only |
| `config.yaml`, `policies/` | CLI prompt rules, the `skillsScope` setting, and cross-cutting policies |

## Change lifecycle

`proposed → applied → archived` — a directory convention, no second status field.

- **proposed** — `pnpm openspec:new <id> --issue <card>` from a `待落地` issue or `修就绪|已落修` bug whose map names it; `## 可观察断言` names its entry. Do not edit `specs/`.
- **applied** — tasks checked; `Delivery Record` filled; `证据坐标` + `先红检查` collected; `Delivery Record.影响面` reconciles with git diff. Issue stays `待落地`; bug moves to `已落修`.
- **archived** — `pnpm closeout -- --apply <id> --issue <card> --review ...` (or `pnpm openspec:archive`) merges delta, archives change, and closes/archives the card (`已结`/`已修`, plus carried `已落修` bug cards with per-card `prove-red` evidence). Then archive any research thread whose last consumer is gone via `pnpm research:archive <slug>` (its README's `git mv` procedure). Flow: `Checkpoint Commit → Review (--review-packet) → single scoped closeout → atomic Archive`.

## Entry and closeout rules

- **收件:** only the wrapper creates a change; a `推敲中`/`需要人` card is not ready.
- **顺序:** one active change at a time — finish and archive it before opening the next; a Change map's N is landing count, not parallel permission. `openspec:new` prints a non-blocking warning when other active changes exist.
- **归档前置:** `pnpm openspec:archive` runs the doc-structure + spec-trace map suites first; missing map rows fail before rename.
- **写入时机:** ready selects the change set; only archive writes `specs/`.
- **验证对账:** `Delivery Record` reports what ran, `验收面` (L0–L4/none), `证据等级`,
  and reconciles `影响面` with actual changed files (no phantom untouched files, no omitted core files).
  When several changes share a commit, the git-derived changed set is their union; the optional
  `Delivery Record.归属文件` manifest lists only this change's own files (every named file must
  be in the git diff) and `影响面` then reconciles against that manifest instead of the union (the shipped-surface guards still read the full git diff);
  issue `--close` itemizes every `ACk: <coordinate>`; skipped checks are named, never hidden.
- **证明层级:** `run-gates` rows in `docs/reference/spec-trace.md` and `checks/mutants/run.ts` suites must target
  public gate/CLI suites, never an internal helper suite (matched by basename anywhere under `tests/`; `tests/cli/*.e2e.ts` is the public CLI exception).
- **卡关闭 ≠ 批准:** `待落地` is not authorization; `protected` needs human `Approval` before apply.
- **收口就是做完:** a change's landing includes its closeout: archive the change and card, then archive any research whose last consumer left via `pnpm research:archive <slug>`. Routine archive confirmation is not a gate; only a method stop condition, `需要人`, or a `protected` Approval pauses.
- **快路径不降底线:** keep artifacts compact, default to 1 change (or `0-change`/`skip_specs`), iterate on targeted specs, and close via `pnpm verify:closeout` + `pnpm closeout -- --apply` instead of repeated full `pnpm test` ([dev-loop](../docs/engineering/dev-loop.md#fast-landing-cadence)).
- **review level:** `protected → user`, `contract with a delta → agent|user`,
  `skip_specs/0-change → skipped` with a note (`seam: tooling|docs` allowed when no guarded path moves). Guarded seams (`gate|protocol|state` or `CHARTER.md` / `checks/gates/`) require `review: user` or `reviewer: subagent:<id>`.
- **no second tracker:** the card keeps its gate; no "card closed, change alive".
- **skip_specs & 0-change:** pure docs/CI/tooling/test maintenance that does not alter product specs, shipped pack contracts, or `protected` surfaces may settle as a `change_count: 0` issue with itemized `ACk` evidence; formally routed maintenance changes use `skip_specs: true` (archive with `--skip-specs`). Touching shipped `packages/bizsim-pack` files (`package.json#files` + `src/client/**`, incl. `presets/`/`scaffold/`) requires either a spec delta or `x-conforms-to: <cap>::<req>` (`--conforms-to`, with regression test evidence) for contract-conforming fixes/refactors. Single coherent changes may land and archive in one clean commit.
- **bugs are changes:** every bug lands through a fix change; a cluster sharing one contract family uses one change (`--carried`), each member keeping its own red→green; `fix: direct` is retired; the diagnosis method is [bug-fix](methods/bug-fix.md).
- **拒绝路线与禁区 (`openspec/rejected/`):** `openspec/` is the single four-quadrant authority (`specs/` What, `rejected/` Rejected, `triggers.md` Deferred, `policies/` cross-cutting); never revive a parallel decision ledger under `docs/`. Positive behavior belongs only in `specs/` (or `CHARTER.md`/`policies/` for repo rules). Promote a rejected route into `openspec/rejected/<domain>.md` (`R-NNN`, <=35 KB per domain) ONLY when it passes all three admission tests in [rejected/README.md](rejected/README.md) (trap, anti-duplication, concrete failure). Reopening an active `R-NNN` requires declaring `Supersedes: R-NNN` in `design.md` (with `class: protected` human `Approval` on protected surfaces) and moving it to `## Superseded` in the same archive commit.
- **history:** `STATUS.md` first; add a supersession row rather than rewriting history; `INDEX.md` is generated; `pnpm openspec:history <id>` reads sealed entries (`pnpm openspec:gc` trims the hot window).
- **skills:** generic `openspec-*` skills are upstream procedures, not this repo's entry: create via `pnpm openspec:new`, archive via `pnpm openspec:archive`, never sync specs outside archive; fresh clones run `openspec update` (`.agents/skills/` stays local).
- **Lifecycle guards:** `config.yaml` attaches `route-create-via-wrapper` to `change.create.before` and `route-archive-via-wrapper` to `change.archive.before` (`mode: auto`). Follow the delivered instructions: bare `openspec new change` / `openspec archive` bypass issue binding, review, and closeout. Run `openspec update` without `--force`; 2.5.0 treats this tracked `openspec/AGENTS.md` as a legacy artifact and `--force` would delete it.

## Commands

```sh
pnpm openspec:rejected [--domain <d>] [--seam <s>] [--cap <domain/cap>] [--json]
pnpm openspec:new <change> --issue <card> [--domain <d>] [--no-spec | --conforms-to <cap>::<req>]
pnpm openspec:check
pnpm openspec:archive <change> --issue <card> --close --review agent|user|skipped
pnpm closeout -- --status|--sync-record|--review-packet|--apply <change>
pnpm research:archive <slug> [--dry-run] [--date YYYY-MM-DD]
pnpm openspec:index
pnpm openspec:audit
pnpm openspec:gc [--dry-run | --apply] [--keep 50]
pnpm openspec:history <id> [--file <rel>] [--list] [--json]
```

## Pointers

Upstream card: [`_backlog/AGENTS.md`](../_backlog/AGENTS.md) · Bridge: [`issues-to-openspec`](methods/issues-to-openspec.md) · Capabilities: [`CAPABILITIES.md`](CAPABILITIES.md) · Shape: [`schemas/bizsim/templates/`](schemas/bizsim/templates/) + `pnpm openspec:check` · History: [`changes/archive/STATUS.md`](changes/archive/STATUS.md).

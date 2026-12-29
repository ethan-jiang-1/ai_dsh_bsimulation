# _backlog — intent ledger

Non-authoritative intent; `openspec` owns the contract. Read the named card; `pnpm backlog:status` instead of scanning.

## Defaults

- **Research first when the answer is unknown.** Pre-research, investigation, and experiments start in a research thread; once the conclusion is settled, promote it to an explicit issue and link both ways. An already-clear implementation intent starts as an issue.
- A `待落地` issue is OpenSpec-ready: it carries `## OpenSpec 落点` (capability, 入口, 看到, 反例, 证据面, 明确不做) and a decided `## Change map`. One active change at a time: finish and archive it before opening the next; N means landing count, not parallel permission.
- Bug fixes share one change per contract family and include every ready sibling; each card still owns its RED→GREEN. Do not open a fix change per card.
- **Finish means archive.** Closeout archives the change and issue/bug; archive every research thread whose last consumer left in the same sweep by its README's `git mv` step. "收口 / 告一段落" means sweep the live backlog now: archive those landed cards and unconsumed research, and report only what truly remains. Never ask for routine permission to archive; only a method stop condition, `需要人`, or a `protected` Approval pauses.

## Five gates, three tracks

`研究 → 定性/ready → 落地 → 审查/验收 → 归档`

| Gate | issue | bug | research |
|---|---|---|---|
| 研究 | `推敲中` | `调查中` | `调研中` |
| 定性/ready | `待落地` | `修就绪` | `已定性` |
| 落地 | `待落地` | `已落修` | 产出卡 |
| 审查/验收 | `待落地` + review | `已落修` + review | `已定性` + review |
| 归档 | `已结` | `已修` / `不修` | 目录 + `> 归档：` |

`落地` names an outcome, not `待落地`: a card-only round declares `- delivery: docs`.
`需要人` is the issue/bug side state (`blocked_by`). `ready` does not authorize; `class`/Approval does.

## Frontmatter is the state

`status` + `opened`; issue `type`; bug `severity` + `source` + `fix` + `family` (registered defect-class slug, or `none` while `调查中`); `blocked_by` only at
`需要人`; at close `review` (`agent|user|skipped`), `reviewed`, `reviewer`,
`review_note` (required when skipped). `backlog:move` is the only writer.
Archived cards keep the old header; the gate enforces live cards only.

## Guards

- `待落地`: `问题与期望结果` + `验收标准` (`AC1..ACn` for owned changes) + `方案与取舍` (check `openspec/rejected/` + `openspec/triggers.md` first) + `## OpenSpec 落点` (capability / 入口 / 看到 / 反例 / 证据面 / 明确不做) + decided `## Change map`; 0-change `why_this_many` starts with `direct:` or `none:`.
- `修就绪`: `## 根因` + `## 修好判据` (new bugs require an observed failure on a real shipped/CI/E2E/eval entry; no speculative static bug-hunt waves); `## 修复编组` records solo/cluster + `类别`/`第几轮`/`升格` (see [defect-class](../tools/backlog/defect-class.ts)); new P0/P1 answer `## 本该红的检查`.
- `family`: a wave-free mechanism slug registered in `probes/analyze/defect-families.json`; `第几轮` must equal the ledger (`pnpm probe:defect-class --card <id>`); round 2 needs `升格` or `局部补丁理由`, round 3 refuses local patches and `input-space-matrix`, and `single-owner` must point at a source owner file (not `tests/`).
- `已落修`: `## 红绿证据` (先红/后绿/变异 + reverse `diff`), `- 永久回归: <file> :: <title>`, system path in `## 修复关联`; `pnpm backlog:prove-red <id>` shows RED then GREEN.
- `已修`: review re-runs `prove-red`; `review_note` records RED/GREEN.
- `已结`/`已修`/`不修`: review + every named change archived (or 0) + same closeout; `已结` itemizes every `ACk: <coordinate>` in `review_note` or `## 落地关联`; `不修` needs reason + `review: user|skipped`.
- `需要人`: `blocked_by`; only a user answer moves it.

## Review is a guard

Mechanical (`verify`, `test`, narrow check) never skips. Level from the change: `protected → user`, `contract → agent|user`, `skip_specs/0-change → skipped` with a note (`skipped` is never verified). Cards touching `seam: gate|protocol|state`, `CHARTER.md`, or `checks/gates/` require `review: user` or independent `reviewer: subagent:<id>` (never bare `agent`).

## Commands

```sh
pnpm backlog:new issue|bug|research --slug <slug>
pnpm backlog:move <id> --status <state> [--change <id>]... [--review ...] [--blocked-by <who>]
pnpm backlog:status
pnpm openspec:rejected --domain <d> [--seam <s>] [--cap <domain/cap>]
pnpm openspec:new <change> --issue <id> [--domain <d>]
pnpm openspec:archive <change> --issue <id> --close --review ...
pnpm backlog:gc [--apply] [--include-research]
pnpm backlog:history <id> [--pool bugs|issues|research] [--list]
```

## Archive and pointers

See [_archive/AGENTS.md](_archive/AGENTS.md): `_archive/ledger.json` seals `epochs[]`, `nextBugIdFloor`, and
redirects (deriving `prunedIds` without duplication), `_archive/escape-stats.json` stores `escape-rate` buckets,
and `pnpm backlog:history <id>` reads L2 git history. `docs-links` checks pointers across disk and `ledger.json`.

Issue/bug: `openspec:archive ... --close --review ...` archives change and card together;
0-change closes via `backlog:move --status 已结 --review`. Research: `pnpm research:archive <slug>` (`git mv` thread + archive index + `> 归档：`).
Templates: [issues](issues/README.md), [bugs](bugs/README.md), [research](research/README.md). Issue bridge:
[issues-to-openspec](../openspec/methods/issues-to-openspec.md). Bug method:
[bug-fix](../openspec/methods/bug-fix.md). Downstream: [openspec/AGENTS.md](../openspec/AGENTS.md).

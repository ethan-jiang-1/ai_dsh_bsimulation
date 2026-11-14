# _backlog — intent ledger

Non-authoritative intent; `openspec` owns the contract. Read the named card;
`pnpm backlog:status` instead of scanning.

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

`需要人` is the issue/bug side state (`blocked_by`). `ready` is not
authorization; the change and its `class`/Approval authorize.

## Frontmatter is the state

`status` + `opened`; issue `type`; bug `severity` + `fix`; `blocked_by` only at
`需要人`; at close `review` (`agent|user|skipped`), `reviewed`, `reviewer`,
`review_note` (required when skipped). The template and initial values are owned
by the pool READMEs; `backlog:move` is the only writer.

No mirrored status line; position must agree. Archived cards keep the old
header; the gate enforces live cards only.

## Guards

- `待落地`: `问题与期望结果` + `验收标准` + `方案与取舍`; a decided `## Change map`; a 0-change `why_this_many` starts with `direct:` or `none:`.
- `修就绪`: `## 根因` + `## 修好判据`; P0/protected use `protected`, not a card rule; new P0/P1 answer `## 本该红的检查`.
- `已落修`: `## 红绿证据` (先红/后绿/变异 + reverse `diff`), `- 永久回归: <file> :: <title>`
  for every severity, and a system path in `## 修复关联`; `pnpm backlog:prove-red <id>`
  must show RED then GREEN; a never-red test or a card-only diff is not a fix.
- `已修`: review re-runs `prove-red`; `review_note` records RED/GREEN.
- `已结`/`已修`/`不修`: review + every named change archived (or 0) + same closeout; `不修` needs a reason and `review: user|skipped`.
- `需要人`: `blocked_by`; only a user answer moves it.

## Review is a guard

Mechanical (`verify`, `test`, narrow check) never skips. Semantic review is
required for cross-surface/persistent decisions, the entry chain, gates,
acceptance/doc contracts, pack public behavior, D-lines, P0/P1; risk-based
otherwise. User acceptance by importance; `protected` always. Level from the
change: `protected → user`, `contract → agent|user`, `skip_specs/0-change →
skipped` with a note. `skipped` is never verified.

## Commands

```sh
pnpm backlog:new issue|bug|research --slug <slug>
pnpm backlog:move <id> --status <state> [--change <id>]... [--review ...] [--blocked-by <who>]
pnpm backlog:status
pnpm openspec:new <change> --issue <id>
pnpm openspec:archive <change> --issue <id> --close --review ...
```

## Archive and pointers

Issue/bug: `openspec:archive ... --close --review ...` archives the change and
the card in one closeout; bug cards are `BUG-<NNN>-<slug>.md`; issues/research
keep the date prefix; a 0-change card closes with
`backlog:move --status 已结 --review`. Research: `git mv` the thread, add the
archive index row, set `> 归档：`; materials are `topic` + `intent`, no status.
Templates: [issues](issues/README.md), [bugs](bugs/README.md), [research](research/README.md). Bridge:
[issues-to-openspec](methods/issues-to-openspec.md). Downstream:
[openspec/AGENTS.md](../openspec/AGENTS.md).

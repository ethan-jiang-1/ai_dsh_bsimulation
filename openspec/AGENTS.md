# openspec/ — contract and change ledger

Authoritative for current behavior and pending changes. `_backlog` is intent;
code is delivery. One change channel. Shapes are owned by
`schemas/bizsim/templates/` + `pnpm openspec:check`; `config.yaml` is the CLI
prompt cache, not the manual.

## What lives here

| Path | Holds |
|---|---|
| `specs/<capability>/spec.md` | current behavior; only archive writes |
| `changes/<id>/` | pending: proposal, design, tasks, delta, `.openspec.yaml` |
| `changes/archive/` | history: read `STATUS.md` first; `INDEX.md` is generated |
| `schemas/bizsim/` | project schema and templates |
| `config.yaml`, `policies/` | CLI prompt rules and cross-cutting policies |

## Change lifecycle

`proposed → applied → archived` — a directory convention, no second status field.

- **proposed** — `pnpm openspec:new <id> --issue <card>` from a `待落地` issue or
  a `修就绪|已落修` bug whose map names the change; a `schema_rev: 2` proposal names its entry in `## 可观察断言`. Proposal/design/tasks are a plan, not authorization; do not edit `specs/`.
- **applied** — tasks checked; the `Delivery Record` filled; `证据坐标` + `先红检查` collected — `not collected` fails once every task is checked.
  The issue stays `待落地`; the bug moves to `已落修`.
- **archived** — `pnpm openspec:archive <id> --issue <card> --close --review ...`
  merges the delta, archives the change, and closes/archives the card in the same
  closeout (`已结`/`已修`); an archived change supports idempotent `--close`.


## Entry and closeout rules

- **收件:** only the wrapper creates a change; a `推敲中`/`需要人` card is not ready, and a hand-made `changes/<id>/` is not a local change.
- **写入时机:** ready only selects the change set; `specs/` is written by
  archive. A proposal is the RFC equivalent; the archived delta + Delivery
  Record are the implemented fact.
- **验证对账:** the Delivery Record reports what ran, `验收面` (L0–L4/none),
  `证据等级`, and reconciles with the card's acceptance and `review`; skipped
  checks are named, never hidden.
- **卡关闭 ≠ 批准:** `待落地` is not authorization; a proposal is not an
  approval. A `protected` change needs the human `Approval` before apply;
  `--close` is bookkeeping, not approval.
- **review level:** `protected → user`, `contract with a delta → agent|user`,
  `skip_specs/0-change → skipped` allowed with a note. Mechanical checks never
  skip; `skipped` is never written as verified.
- **no second tracker:** the card keeps its gate; the change's tasks and the
  session todo carry execution. No "card closed, change alive".
- **skip_specs:** docs/tooling only; never for behavior. Archive with
  `--skip-specs`.
- **bugs are changes:** every bug lands through a fix change; one change may
  carry related bugs (`--carried`) with their own `## 红绿证据`. `fix: direct` is retired.
- **history:** `STATUS.md` first; do not rewrite an archived conclusion; add a
  supersession row. `INDEX.md` is generated; do not hand-edit.
- **skills:** generic OpenSpec skills are procedures; this manual and the
  wrappers are the local contract.

## Commands

```sh
pnpm openspec:new <change> --issue <card>
pnpm openspec:check
pnpm openspec:archive <change> --issue <card> --close --review agent|user|skipped
pnpm openspec:index
pnpm openspec:audit
```

## Pointers

Upstream card: [`_backlog/AGENTS.md`](../_backlog/AGENTS.md). Bridge:
[`issues-to-openspec`](../_backlog/methods/issues-to-openspec.md). Shape:
[`schemas/bizsim/templates/`](schemas/bizsim/templates/) + `pnpm openspec:check`.
History: [`changes/archive/STATUS.md`](changes/archive/STATUS.md).

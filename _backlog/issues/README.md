# Issues

An issue is a clarified problem or design question, not an authorization. If the
answer is still unknown, start in [research](../research/README.md); once the
conclusion is settled, promote it into this explicit issue. The state machine,
review matrix, and commands are in [../AGENTS.md](../AGENTS.md); the bridge to a
change is [issues-to-openspec](../../openspec/methods/issues-to-openspec.md).

## Template

New cards come from `pnpm backlog:new issue --slug <slug> --title "..."`. The
shape is owned by [`tools/backlog/templates/issue.md`](../../tools/backlog/templates/issue.md);
do not hand-copy a template that can drift.

```yaml
---
status: 推敲中
opened: YYYY-MM-DD
type: Feature | Task | 未定
---
```

Sections: `## 问题与期望结果`, `## 当前情况`, `## 未决问题`, `## 下一步`,
`## 方案与取舍`, `## OpenSpec 落点`, `## 验收标准`. Add `## Change map` when the
capability boundary is decided.

## OpenSpec 落点

The ready issue copies the proposal's inputs so `openspec:new` does not re-open
the question:

- `capability`: `openspec/specs/<domain>/<capability>`, or `none: <skip_specs reason>`
- `入口` / `看到` / `反例`: the observable assertion (a real page/command/skill, not a test file)
- `证据面`: the planned regression or check seam
- `明确不做`: concrete non-scope

The template owns the fields; change design and tasks still live only in the
change.

## States

`推敲中` → `待落地` → `已结`, plus `需要人` (blocked on a named human). There is
no `落地中` and no `待审`: the card is a judgment record, not a task tracker; the
change's tasks/session todo carry execution, and review is a record, not a state.

## Ready guard (`待落地`)

- `## 问题与期望结果`, `## 验收标准`, and `## 方案与取舍` have content (check the owning domain's `openspec/rejected/<domain>.md` and `openspec/triggers.md` before settling the approach).
- `## OpenSpec 落点` has real `capability`, `入口`, `看到`, `反例`, `证据面`, and `明确不做` values (not placeholders); `backlog:move` and `checkCardShape` share the reader.
- `## Change map` exists and is decided (not `pending`). A 0-change map's
  `why_this_many` starts with `direct:` or `none:`; a 0-change card closes from
  `待落地` or `推敲中` with `- change: none (<reason>)`.
- `待落地` is **not** authorization. The change and its `class`/Approval authorize.

## Close guard (`已结`)

- `review: agent|user|skipped` + `reviewed` + `reviewer` + `review_note` recorded.
  The level comes from the change: protected → user; contract → agent|user;
  skip_specs/0-change → skipped is allowed with a reason.
- Every named change exists and is archived; the `## 落地关联` names each one
  (`- change: <id> (archived ...)`) or `- change: none (<reason>)`.
- The card and the change archive in the same closeout:
  `pnpm openspec:archive <change> --issue <card> --close --review ...`.
- After the last live issue/bug consumer is archived, archive its research
  thread in the same sweep; do not wait for a user reminder.
- `已结` is terminal; a new question is a new card referencing the old one.

## Change map

```markdown
## Change map
- change_count: pending | 0 | 1 | N
- changes: none | <change-name>, ...
- carried_by: <change-name>          # only with 0 + none
- why_this_many:
- not_split_because:
- landing_order:
```

`pending` is legal while the capability boundary is open; it is not legal at
`待落地`/`已结`. The cardinality procedure and split boundaries live in the
method; this README does not repeat them.

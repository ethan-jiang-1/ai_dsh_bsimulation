# Issues

An issue is a clarified problem or design question, not an authorization.

Template:

```markdown
# Issue: <short title>
> 立卡: YYYY-MM-DD | 状态: 推敲中 | 类型: Feature/Task/未定
```

`状态` is one of `推敲中`, `已完备`, `需要人` (blocked on a named human),
`已结`. `pnpm openspec:check` rejects anything else. `## Change map` is optional
while `推敲中` / `需要人` and required at `已完备` / `已结`.

```markdown
## 问题与期望结果
## 当前情况
## 未决问题
## 下一步
## 方案与取舍
## 验收标准
## Change map
- change_count: pending | 0 | 1 | N
- changes: none | <change-name>, ...
- carried_by: <change-name>          # optional; only with 0 + none
- why_this_many:
- not_split_because:
- landing_order:

## 落地关联
- change: none
```

`pending` is a legal not-decided state; `0` means no OpenSpec change; `1..N`
are owned changes; `carried_by` means another card's change delivers this one.
A closed card needs a `- change: ...` or `- change: none (<reason>)` line.

Graduation: see [../methods/issues-to-openspec.md](../methods/issues-to-openspec.md).

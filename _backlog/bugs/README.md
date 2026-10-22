# Bugs

Template:

```markdown
# BUG-NNN: <one-line symptom>
> 严重级别: P0/P1/P2 | 发现: YYYY-MM-DD | 状态: 调查中
> 修复: <change-name or none>

## 症状
## 根因
## 复现
## 修好判据
## 修复关联
```

Status: `调查中` → `修就绪` (root cause + fix plan + criteria) → `已落修`
(change landed) → `已修` (criteria met + evidence). That is the whole enum;
`pnpm openspec:check` rejects anything else. Fixed bugs are never reopened; a
regression is a new bug that references the old one.

A bug card needs `## 症状`, `## 根因`, `## 复现`, `## 修好判据`, and
`## 修复关联` (or an explicit `none`); the check enforces the shapes, not the prose.

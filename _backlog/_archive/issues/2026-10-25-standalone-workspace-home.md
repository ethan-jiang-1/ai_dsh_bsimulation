# Issue: standalone first-use workspace stays inside the home

> 立卡: 2026-10-25 | 状态: 已结 | 类型: Task

## 问题与期望结果

When a fresh standalone profile starts the Web UI, DSH creates its first-use
workspace under the OS Documents directory (`~/Documents/deepseek-harness/
default-workspace`), outside the standalone home chosen by `bsim setup`. That
breaks the expectation that a standalone environment keeps its data under its
own home and makes the first page turn run in a directory unrelated to the
case root.

## 当前情况

Observed during the 2026-10-25 live closeout test: a `bsim setup` profile
opened the Web UI and the session cwd was
`~/Documents/deepseek-harness/default-workspace`, while the case root was a
separate temporary directory. DSH's `workspace-controller` accepts a
`documentsDirectory` config; `bsim setup` currently writes no such row.

## 方案与取舍

- Do nothing: document that DSH writes its default workspace under Documents;
  the user must move it. Rejected: a standalone home should own its data.
- Set `workspace-controller.documentsDirectory` to `<home>/workspace-documents`
  in the profile patch when setup creates or adopts the profile, and create the
  directory. The first-use default becomes
  `<home>/workspace-documents/deepseek-harness/default-workspace`.
- `bsim doctor` checks the directory is writable. It does not register a case
  workspace; the user still opens the case with the workspace control, which is
  the honest DSH boundary.
- Do not override an existing `workspace-controller` row written by the user;
  report it instead.

## 验收标准

- `bsim setup` writes a `workspace-controller` row with a quoted
  `documentsDirectory` under the selected home (unless the user already set the
  row), creates the directory, and records it in `setup.json`.
- `--dump-config` shows the configured documents directory.
- `bsim doctor` checks the directory and passes a clean setup.
- A fresh page uses a default workspace under the home, not OS Documents; the
  case still requires the explicit workspace step.
- Existing profiles without the row keep working; no migration.

## Change map

- change_count: 1
- changes: standalone-workspace-home
- why_this_many: one configuration-and-doctor contract; the setup row, the
  directory, and the doctor check land together.
- not_split_because: a row without a directory check can silently point at a
  dead path, and a directory without the row does not change DSH's default.
- landing_order: setup row -> doctor check -> docs -> clean-profile observation.

## 落地关联

- change: `standalone-workspace-home` (archived 2026-10-25)

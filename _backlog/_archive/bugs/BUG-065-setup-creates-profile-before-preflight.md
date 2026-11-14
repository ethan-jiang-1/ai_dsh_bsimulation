---
status: 不修
opened: 2026-11-14
severity: P2
fix: none
review: skipped
reviewed: 2026-11-14
review_note: Not a defect under the current contract: deployment spec 'Setup records an installed deployment' and D97 explicitly allow creating the bare web profile when missing; the observed profiles/bizsim is that bare profile, the failed run wrote no setup record, and D94's 'never creates a profile' was amended by D97. The misleading preflight comment is a separate docs nit.
---

# BUG-065: bsim setup 在 pack 预检失败前创建 profile

## 症状

`bsim setup` 在 pack 预检失败前已经创建了 web profile：

```text
status 2
stderr: bsim: pack is not a profile layer; install it ... then rerun bsim setup
home exists true
profiles [ 'bizsim' ]
```

空 home 上运行一次失败的 setup，会留下 `profiles/bizsim`。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/setup.mjs` 的 `ensureWebProfile` 在
`--from-default-profile` 时调用 DSH 创建 profile（:62-88），而 pack 是否已是
profile layer 的 preflight 在它之后（:150-156）。代码注释写“Nothing is written
before this passes”，但 profile 已经写了。

## 复现

```sh
base=$(mktemp -d)
node packages/bizsim-pack/scripts/bsim/cli.mjs setup \
  --home "$base/userhome" --profile bizsim --workspace "$base/ws" --dsh "$(command -v dsh)"
# exit 2; "$base/userhome/profiles/bizsim" exists
```

## 本该红的检查

`tests/cli/setup.e2e.mjs` 的“pack is not a profile layer”用**已存在**的 profile；
没有空 home 的“preflight 失败不创建 profile”用例。

## 修好判据

- 永久回归: `tests/cli/setup.e2e.mjs` ::
  `a failed setup on a fresh home creates no profile`。
- 先验证当前 profile（存在且含 web bundle + pack layer）；只有全部通过才
  `ensureWebProfile`，或把创建放到显式 `--create`/用户安装步骤。
- 保留已存在 profile 的 preflight 失败不写。

## 修复关联

- 期望 `fix: direct`（setup 顺序/预检）。
- oracle：D94 “setup records an already installed deployment and never installs,
  creates or edits a profile”；setup 自身的 preflight 注释。

---
status: 修就绪
opened: 2026-11-17
severity: P2
fix: install-guidance
---

# BUG-115: bsim setup's no-row error directs users to a link: development install

## 症状

`bsim setup` 在 profile 没有 pack row 时返回的错误其实已经指向用户安装（Plugins 页 /
`dsh plugin --profile <p> add <spec>`）。真正的缺陷在移除 flag 的提示：传 `--link` 时
返回的是

> bsim setup no longer installs; use `dsh plugin --profile <p> add link:<pack>` for a
> development profile

（[setup.mjs](../../packages/bizsim-pack/scripts/bsim/commands/setup.mjs) 的 `REMOVED_FLAGS`）。
它只给 `link:`（开发安装），没有并列给出受支持的 `dsh plugin --profile <p> add
<tarball-or-registry>`；`bsim setup` 是安装用户的 runtime 命令，提示应先把用户安装写清楚，
再把 `link:` 标成 development-only。

## 根因

错误信息把仓库开发流程（`link:<pack>`）当成默认补救；运行时命令应优先给用户安装
（`dsh plugin --profile <p> add <tarball-or-registry>`）。owner：
`packages/bizsim-pack/scripts/bsim/commands/setup.mjs`。boundary：`bsim setup`
仍然不安装、不写 row；错误仍要 actionable；`link:` 只应在开发文档里出现。
证伪：错误信息同时给出 user install 且 `link:` 被标为 dev-only，这个观察就不成立。

## 复现

```sh
grep -n "no longer installs\|link:<pack>" packages/bizsim-pack/scripts/bsim/commands/setup.mjs
```

在临时 profile 里运行 `bsim setup --home <tmp> --profile bizsim`（没有 pack row），
观察错误只给 `link:`；没有 `file:`/registry/manual 指引。

## 本该红的检查

`install-literals` 检查 README 的 tarball/version，不检查 runtime error 的安装
指引；`doc-contract` 不覆盖 CLI 错误文案。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-108（user-facing install guidance names the supported user install first）
- 同组: BUG-108（primary）

## 修好判据

- 永久回归: `tests/checks/release/install-literals.test.mjs` :: `bsim setup's no-row error names the supported user install, not only link:`
  同时保持 `bsim setup` 不安装、不写 row；`--json` 输出不变。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/scripts/bsim/commands/setup.mjs` +
`tests/checks/release/install-literals.test.mjs`。同类位置：
[BUG-108](BUG-108-pack-readme-install-dev-commands.md) 的 README 安装块是同一
“dev 安装当成默认”的问题。

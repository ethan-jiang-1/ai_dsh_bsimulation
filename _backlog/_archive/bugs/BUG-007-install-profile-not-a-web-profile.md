---
status: 已修
opened: 2026-11-03
severity: P1
fix: install-web-profile-guard
review: agent
reviewed: 2026-11-03
reviewer: agent
review_note: two negative tests in tests/cli/setup.test.mjs; verify+test green after archive
---

# BUG-007: install-profile-not-a-web-profile

## 症状

两个相邻的安装面缺陷，都能让用户拿到一个"看起来装好了、其实开不出页面"的部署：

1. **`bsim doctor` 不检查 Web 面。** 一个只有 `@deepseek-ai/dsh-base` 的 profile（`dsh
   plugin add` 先于建 profile 时 host 会自动这样初始化）能通过 doctor：`profile`、
   `profile-bundles`、`pack-selected`、`pack-dependency` 全部 PASS，随后
   `bsim start` 起来没有任何 BizSim 页面。
2. **`bsim setup` 可以覆盖一个已存在的目录。** 创建分支只在
   `profiles/<p>/package.json` 不存在时走 `--from-default-profile web`，而 vendor 的
   这个命令会**先移走再删除**目标目录；如果该目录里有用户文件但没有 package.json，
   它们会被静默清掉。

## 根因

`ensureWebProfile` 的守卫写在"创建之后"（检查 `dsh.profile.bundles` 是否含
`@deepseek-ai/dsh-web-app`），而不是"创建之前"（检查目录是否存在）；`bsim doctor` 复制了
bundle 列表却没有复制这条 Web 面断言。两个命令对"什么是一个可用的 profile"没有共享
同一条判据。

## 复现

```sh
# 1. doctor 放行一个没有 Web 面的 profile
mkdir -p /tmp/h/profiles/bizsim
printf '{"dsh":{"profile":{"bundles":["@deepseek-ai/dsh-base","dsh-bizsim-pack"]}},"dependencies":{"dsh-bizsim-pack":"file:x"}}' \
  > /tmp/h/profiles/bizsim/package.json
node packages/bizsim-pack/scripts/bsim/cli.mjs doctor --home /tmp/h --profile bizsim --no-port

# 2. setup 会清掉一个不是 profile 的目录
mkdir -p /tmp/h2/profiles/bizsim && echo keep-me > /tmp/h2/profiles/bizsim/notes.txt
node packages/bizsim-pack/scripts/bsim/cli.mjs setup --home /tmp/h2 --profile bizsim
```

## 本该红的检查

`bsim doctor` 未断言 profile 包含 `@deepseek-ai/dsh-web-app`，且 `tests/cli/setup.e2e.mjs` 缺少非 Web profile 与非空非 profile 目录守卫负控。

## 修好判据

- 永久回归: tests/cli/setup.e2e.mjs :: doctor fails a profile that carries the pack but no Web surface

- `bsim doctor` 增加一条 `web-surface` 检查：profile 的 `dsh.profile.bundles` 不含
  `@deepseek-ai/dsh-web-app` 时报错并说明 `bsim start` 开不出页面。
- `bsim setup` 在创建 profile 之前检查目录：存在且非空、且没有 `package.json` 时拒绝，
  并保留原文件；只对空目录或确实不存在的目录走创建。
- 两条都有负例测试；`pnpm verify` + `pnpm test` + `pnpm openspec:check` 绿。
- 规范：`deployment` 增加两条 requirement，`docs/spec-trace.md` 各有一行。

## 修复关联

fix change `install-web-profile-guard`（两条 ADDED requirement，`class: contract`）。

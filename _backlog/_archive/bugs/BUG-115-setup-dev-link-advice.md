---
status: 已修
opened: 2026-11-17
severity: P2
fix: install-guidance
review: agent
reviewed: 2026-11-18
reviewer: subagent:7a9dcac1-f8a5-48c2-b904-7e6a865f2be1
review_note: backlog:prove-red BUG-115 RED then GREEN (not ok 1 - bsim setup's no-row error names the supported user install, not only link:); review findings addressed (setupHint picks the ['link'] row; README restructure and predicate wiring)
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

- 先红: `node --test --test-name-pattern="bsim setup's no-row error names the supported user install, not only link:" tests/checks/release/install-literals.test.mjs` -> `--link` 的移除提示只给 `link:<pack>`（dev 安装），没有并列给出 tarball/registry 安装
- 后绿: 同一命令 -> pass；`node --test tests/checks/release/install-literals.test.mjs` 9 pass（含 re-cut 后的 artifact record）
- 变异: `pnpm backlog:prove-red BUG-115-setup-dev-link-advice`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/setup.mjs a/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
index 6fea8b6..94ee67e 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
@@ -99,7 +99,7 @@ function ensureWebProfile(invocation, home, profile, env) {
 const REMOVED_FLAGS = new Map([
   ['install', 'bsim setup no longer installs; use the DSH Plugins page or `dsh plugin --profile <p> add <spec>`'],
   ['from-tarball', 'bsim setup no longer installs; use the DSH Plugins page or `dsh plugin --profile <p> add file:<tarball>`'],
-  ['link', 'bsim setup no longer installs; add the pack with `dsh plugin --profile <p> add <tarball-or-registry>`. For a development checkout only, use `add link:<pack>`.'],
+  ['link', 'bsim setup no longer installs; use `dsh plugin --profile <p> add link:<pack>` for a development profile'],
   ['profile-mode', 'profile modes are removed: the profile belongs to the user; select the Lead preset in the client or Settings'],
   ['confine-workspace', 'workspace confinement is removed: configure the workspace-controller row yourself if you want it'],
   ['data', '--data was removed in 0.3.0; pass --workspace <project directory>'],
```

## 修复关联

fixed by `install-guidance`；落地 `packages/bizsim-pack/scripts/bsim/commands/setup.mjs` 的 `REMOVED_FLAGS`（`--link` 提示改为先给 `add <tarball-or-registry>`，再把 `link:` 标成 development-only）与 `checks/gates/release.mjs` 的 `setupHintProblems`。同类位置：pack README 的 Install 段（BUG-108）。

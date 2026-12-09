---
status: 修就绪
opened: 2026-12-09
severity: P0
fix: docs-command-and-artifact-truth
family: doc-command-truth
---

# BUG-675: The shipped manual prints a bsim uninstall command that the CLI rejects


# BUG-675: The shipped manual prints a bsim uninstall command that the CLI rejects

## 症状

It exits 2 with `bsim: missing --home <dir>; the target home must be explicit`. The command's own usage line is `bsim uninstall --home <dir> [--profile <name>] [--legacy-rows] ...`; only the standalone doc shows the working form (docs/distribution/standalone.md:108 `bsim uninstall --home <dir> --profile <p>`).

契约：_dist/安装手册.md:204 — node "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" uninstall --profile bizsim   # 只删部署记录 (same form at :212 with --legacy-rows; packages/bizsim-pack/README.md:211 shows `uninstall --profile <p>`; README.md:93 tells the reader `bsim uninstall` removes the deployment record)

影响：The shipped manual's uninstall step and its 0.3.x legacy-row cleanup — the recovery path for the one profile-patch write the product performs — are impossible as written. An operator at exactly the moment they need the repair step (removing the pack / cleaning a 0.3.x profile) gets a usage error and no removal, and may conclude the deployment record cannot be removed without hand-editing the home.

## 根因

期望：The manual's command exits 0 and reports `setup record: removed`/`absent` (or removes the four 0.3.x rows with --legacy-rows), so an upgrader can clean the deployment record and the legacy profile patch.

文档与实现分叉：`packages/bizsim-pack/scripts/bsim/commands/uninstall.ts:53-56`；修复落在文档（或实现）一侧，并补一条可执行的真值检查。

## 复现

```sh
source tools/dev/env.sh && node packages/bizsim-pack/scripts/bsim/cli.mjs uninstall --profile bizsim  ->  stderr `bsim: missing --home <dir>; the target home must be explicit`, exit 2. Adding the home (node .../cli.mjs uninstall --home "$DSH_HOME" --profile bizsim) -> exit 0, `setup record: absent` + `dsh plugin --profile bizsim remove dsh-bizsim-pack`.
```

## 本该红的检查

文档门禁（docs-links / readme-limits）只看链接与长度，不执行文档里打印的命令，所以该形状没有红的检查。

## 修复编组

- 编组: cluster
- 共同契约: 文档里打印的每个命令/取值都必须可在当前树上原样执行或与产物一致。
- 同组: BUG-676, BUG-677, BUG-678, BUG-679, BUG-680, BUG-681, BUG-682, BUG-683, BUG-684, BUG-685, BUG-686
- primary: BUG-675

## 修好判据

永久回归断言：`the manual uninstall command carries the required home`；相邻文档保持既有声明。
- 永久回归: `tests/contracts/docs-truth.spec.ts` :: `the manual uninstall command carries the required home`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/uninstall.ts:53-56`

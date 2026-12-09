---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: docs-command-and-artifact-truth
family: doc-command-truth
---

# BUG-685: The distribution contract says bsim never edits a profile patch while uninstall --legacy-rows does


# BUG-685: The distribution contract says bsim never edits a profile patch while uninstall --legacy-rows does

## 症状

`bsim uninstall --legacy-rows` rewrites `<home>/profiles/<p>/cordis.patch.yml` (exact block-text match; edited rows kept), and the manual tells 0.3.x upgraders to run exactly that.

契约：docs/distribution/contract.md:42 — "it never starts a server, never installs the pack, and never edits a profile patch."

影响：A user or auditor who read the distribution contract believes the CLI cannot touch their profile patch, then runs the 0.3.x cleanup and gets a profile-patch write. The docs disagree about the product's only write outside the run set — the fact a cautious operator needs before running the cleanup.

## 根因

期望：Either the contract lists the documented --legacy-rows write as the one exception, or the CLI never writes a profile patch.

文档与实现分叉：`packages/bizsim-pack/scripts/bsim/commands/uninstall.ts:76-81 (`writeProfilePatch` when --legacy-rows matches the four 0.3.x blocks); instructed at _dist/安装手册.md:212; described in docs/distribution/pack-conformance.md:113-120 ("The profile-patch adapter is the only one that writes ... `bsim uninstall --legacy-rows` removes the four rows")`；修复落在文档（或实现）一侧，并补一条可执行的真值检查。

## 复现

```sh
grep -n "writeProfilePatch" packages/bizsim-pack/scripts/bsim/commands/uninstall.ts  ->  :81 `if (rowsRemoved.length > 0) writeProfilePatch(current.file, outcome.text)`; grep -n "never edits a profile patch" docs/distribution/contract.md  ->  :42.
```

## 本该红的检查

文档门禁（docs-links / readme-limits）只看链接与长度，不执行文档里打印的命令，所以该形状没有红的检查。

## 修复编组

- 编组: cluster
- 共同契约: 文档里打印的每个命令/取值都必须可在当前树上原样执行或与产物一致。
- 同组: BUG-675, BUG-676, BUG-677, BUG-678, BUG-679, BUG-680, BUG-681, BUG-682, BUG-683, BUG-684, BUG-686
- primary: BUG-675

## 修好判据

永久回归断言：`the distribution contract records the legacy-rows profile write`；相邻文档保持既有声明。
- 永久回归: `tests/contracts/docs-truth.spec.ts` :: `the distribution contract records the legacy-rows profile write`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/uninstall.ts:76-81 (`writeProfilePatch` when --legacy-rows matches the four 0.3.x blocks); instructed at _dist/安装手册.md:212; described in docs/distribution/pack-conformance.md:113-120 ("The profile-patch adapter is the only one that writes ... `bsim uninstall --legacy-rows` removes the four rows")`

---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: docs-command-and-artifact-truth
family: doc-command-truth
---

# BUG-679: pack-conformance counts 25 hidden UI rows while the patch hides 28


# BUG-679: pack-conformance counts 25 hidden UI rows while the patch hides 28

## 症状

28 disabled rows: ui-agent-preset, ui-agent-team, ui-brand-official, ui-permission, ui-plugin-manager, ui-schedule, entry-customization, ui-sidebar-terminal, ui-trajectory, ui-goal, ui-plan, ui-jobs, ui-cordis, ui-workflow-run, ui-skill, skill-office, session-log-download, command-feedback, ui-message-feedback, 8 ui-settings*/ui-shortcuts panels, ui-sidebar-files.

契约：docs/distribution/pack-conformance.md:27 — "hides 25 host-only Web UI and developer chrome rows" (enumeration omits ui-agent-team, ui-brand-official, skill-office)

影响：The publish contract a reviewer diffs against the shipped patch is three rows behind 0.6.0: an operator predicting which DSH surfaces BizSim removes (the Plugins page, Agent Teams, brand, Office skills) undercounts. It is also a direct two-doc contradiction (25 vs 28) for the same fact.

## 根因

期望：25 disabled rows matching the contract's enumeration.

文档与实现分叉：`packages/bizsim-pack/cordis.patch.yml (28 rows with `disabled: true`); packages/bizsim-pack/README.md:16,31 say 28; _dist/安装手册.md:171 says ui-agent-team / ui-brand-official / skill-office are disabled by default`；修复落在文档（或实现）一侧，并补一条可执行的真值检查。

## 复现

```sh
node -e "const t=require('fs').readFileSync('packages/bizsim-pack/cordis.patch.yml','utf8');console.log([...t.matchAll(/^- id: \S+\n  disabled: true/gm)].length)"  ->  28.
```

## 本该红的检查

文档门禁（docs-links / readme-limits）只看链接与长度，不执行文档里打印的命令，所以该形状没有红的检查。

## 修复编组

- 编组: cluster
- 共同契约: 文档里打印的每个命令/取值都必须可在当前树上原样执行或与产物一致。
- 同组: BUG-675, BUG-676, BUG-677, BUG-678, BUG-680, BUG-681, BUG-682, BUG-683, BUG-684, BUG-685, BUG-686
- primary: BUG-675

## 修好判据

永久回归断言：`the publish contract counts every disabled row`；相邻文档保持既有声明。
- 永久回归: `tests/contracts/docs-truth.spec.ts` :: `the publish contract counts every disabled row`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/cordis.patch.yml (28 rows with `disabled: true`); packages/bizsim-pack/README.md:16,31 say 28; _dist/安装手册.md:171 says ui-agent-team / ui-brand-official / skill-office are disabled by default`

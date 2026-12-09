---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: docs-command-and-artifact-truth
family: doc-command-truth
---

# BUG-686: README and the manual name a BizSim Cockpit label the Web client does not render


# BUG-686: README and the manual name a BizSim Cockpit label the Web client does not render

## 症状

The right-sidebar tab chip and its title render `t('tab.title')` = 'BizSim' (both locales); 'Cockpit' exists only in internal identifiers (CockpitShell, CockpitHub, openCockpitTab). The Start page shows the hero brand mark and quickstart dock; the cockpit itself is a right-sidebar tab.

契约：README.md:47 — "Start page/right sidebar has **BizSim Cockpit** (`Brief`/`简报`, `Process`/`过程`, and `Run settings`/`推演设置` segments)"; _dist/安装手册.md:158 repeats it as the install sign

影响：The README/manual install-check tells a new user to look for a label that never appears; a user who does not equate 'BizSim Cockpit' with the 'BizSim' tab may believe the client half did not mount, and check the config/dump instead of opening the tab.

## 根因

期望：A UI element labeled 'BizSim Cockpit' on the Start page/right sidebar.

文档与实现分叉：`packages/bizsim-pack/src/client/contract/dictionaries-en.ts:4 (`'tab.title': 'BizSim'`) and dictionaries-zh.ts:4; packages/bizsim-pack/src/client/registration.tsx:110-147 (tab title/guide come from tab.title; no user-facing 'Cockpit' string anywhere in the dictionaries)`；修复落在文档（或实现）一侧，并补一条可执行的真值检查。

## 复现

```sh
grep -rn "Cockpit" packages/bizsim-pack/src/client/contract/dictionaries-en.ts packages/bizsim-pack/src/client/contract/dictionaries-zh.ts  ->  no user-facing match; grep -n "tab.title" packages/bizsim-pack/src/client/contract/dictionaries-en.ts  ->  :4 `'tab.title': 'BizSim'`.
```

## 本该红的检查

文档门禁（docs-links / readme-limits）只看链接与长度，不执行文档里打印的命令，所以该形状没有红的检查。

## 修复编组

- 编组: cluster
- 共同契约: 文档里打印的每个命令/取值都必须可在当前树上原样执行或与产物一致。
- 同组: BUG-675, BUG-676, BUG-677, BUG-678, BUG-679, BUG-680, BUG-681, BUG-682, BUG-683, BUG-684, BUG-685
- primary: BUG-675

## 修好判据

永久回归断言：`the install signs name the labels the client renders`；相邻文档保持既有声明。
- 永久回归: `tests/contracts/docs-truth.spec.ts` :: `the install signs name the labels the client renders`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/client/contract/dictionaries-en.ts:4 (`'tab.title': 'BizSim'`) and dictionaries-zh.ts:4; packages/bizsim-pack/src/client/registration.tsx:110-147 (tab title/guide come from tab.title; no user-facing 'Cockpit' string anywhere in the dictionaries)`

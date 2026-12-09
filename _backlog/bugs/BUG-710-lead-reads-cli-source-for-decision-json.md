---
status: 调查中
opened: 2026-12-09
severity: P2
fix: none
family: none
---

# BUG-710: Lead 靠 grep/sed 读自家 CLI 源码来学 DECISION.json 字段

## 症状

一次真实 Lead 会话（`session-e2448af5`，证据见 `_backlog/_archive/research/2026-12-09-kickoff-roadmap-ux/2026-12-09-live-session-autopsy.md` 与 `kickoff-roadmap-ux.md` §8）在约 1903 s 之后，为写 `assessment/DECISION.json` 而对自家 `lib/bsim-cli.js` 反复 `grep`/`sed`（≥8 次，工具描述为英文），用读源码的方式学字段结构。预期：`synthesize`/`deliver` 技能或 `bsim` 自身给出可直接照抄的结构，Lead 不需要读 CLI 源码；`agent/orchestration` 要求 Lead 只读工作区、附件库与人类给定路径（该需求针对宿主 home 树，这里读的是安装包内文件，未被覆盖）。用户在界面上能看到这些读源码动作，也拖慢了出简报的时间。

本卡只记症状：根因、复现与修法尚未调查（未判定是技能缺结构说明，还是 `bsim brief` 的错误提示不够自解释）。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号；
     说出哪些相邻路径必须不受影响（boundary），以及什么观察能证伪它；
     先查 `pnpm openspec:rejected --domain <domain>`，避免修法复活已拒绝路线。 -->

## 复现

<!-- 最小、确定、走真实入口（CLI/tarball/client）。`runtime/` 下的脚本只是便利，
     不是复现：把命令/输入写进卡里，或让永久回归测试成为复现。 -->

## 本该红的检查

<!-- P0/P1：这次漏掉了哪条检查面（空间/执行/类型/入口/断言/可见性），为什么它没红；
     没有就写 `none: this is a new face`。 -->

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `pnpm exec vitest run --config vitest.config.ts -t "<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->

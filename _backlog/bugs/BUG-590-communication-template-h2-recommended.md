---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: hitl-option-binding
---

# BUG-590: COMMUNICATION.md 的 H2 示例仍写『采纳（Recommended）』，与 preset/OPERATIONS 的『H2 不加推荐』硬规则直接冲突

## 症状

- **契约要求**：
  - `packages/bizsim-pack/presets/lead/preset.patch.yml:19`：**H2（`candidate_disposition`：不设超时、不加 `(Recommended)`，推荐写正文）**；
  - `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md:8`：`candidate_disposition` on its own card（**no timeout, no `(Recommended)` tag**; the recommendation is in the body）；
  - 同一 preset 又规定：**建案后读当前 run 的 `reference/COMMUNICATION.md`** 作为阶段简报与决策卡格式。也就是说 Lead 真正照抄的 H2 卡模板就是 COMMUNICATION.md。
- **实际观察**（静态文件矛盾，可直接 grep）：
  1. `scaffold/templates/run/reference/COMMUNICATION.md` §H2 示例（中文，约 L78）：
     `1. 采纳（Recommended）—— 附条件：<2-3 条必须满足的条件>`；紧随其后的卡片规则还写「推荐项置首，label 末尾带 `(Recommended)`」。
  2. 英文镜像 §8.4 H2 card（约 L175）：`1. Adopt (Recommended) — conditions: ...`。
  3. 这两处**直接违反** preset/OPERATIONS 的 H2 硬规则；Lead 按 preset 的指令去读 COMMUNICATION.md，照模板产出的 H2 卡就会带 `(Recommended)`，把最终采纳决定默认推荐给人类。本轮 BUG-587 展示的正是这个推荐在客户端 Brief 里被放大的效果。
- **影响**：H2 是「最终采纳」的人工检查点，产品明确要求它由人主导、不得默认推荐；该模板把非法的默认推荐写进了 Lead 必读的卡格式，属于用户可见的治理/UX 缺陷（聊天卡与预览都会出现推荐）。
- **证据**：`runtime/explore/evidence/BUG-590/evidence.json`。

## 根因

- H2「不设默认推荐」的规则写在 `presets/lead/preset.patch.yml` 与 `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`，但 case-level 的 `COMMUNICATION.md` 卡模板（中英双语）未同步；模板里的全局规则「推荐项置首并带 (Recommended)」没有为 `candidate_disposition` 设例外，而它的 H2 示例本身还示范了 `(Recommended)`。
- 没有任何测试/门禁把「H2 示例不含 (Recommended)」作为不变量；`executive-language` 等测试只钉五段式/卡模板结构，不校验这条治理规则。
- 必须不受影响的相邻路径：H0/H1 的 `(Recommended)` 仍合法（H0 允许、H1 允许）；OPERATIONS 的 H2 规则不变；客户端 H2 的 adopt/revise/alternative/reject 选项渲染（BUG-587）仍要修；聊天卡与 Brief 的「在对话里回答」提示不变。
- 证伪观察：若 COMMUNICATION.md 的 H2 示例（中英）不再含 `(Recommended)`，且卡片规则明确 candidate_disposition 例外，则本卡不成立。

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
- 编组: cluster
- 共同契约: H2 `candidate_disposition` 不得出现默认推荐（聊天卡、模板、Brief、Studio 一致）；H0/H1 的推荐保留。
- 同组: BUG-587（H2 Brief/Studio 显示建议项 + 推荐）、BUG-588（H1 选项集非法）——同一「HITL 选项/推荐绑定」契约家族。
- 不并组: BUG-579（not_ready 不渲染 HITL）是可见性；BUG-586（PEV 门禁误报）无关。

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/contracts/executive-language.spec.mjs` :: `the H2 card template in zh and en contains no (Recommended)`
- 保持 H0/H1 的 (Recommended) 示例与 OPERATIONS 的 H2 规则不变。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->

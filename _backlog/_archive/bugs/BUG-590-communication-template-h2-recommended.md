---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-hitl-visibility-and-option-binding
family: hitl-option-binding
review: agent
reviewed: 2026-12-05
reviewer: subagent:349ed615-b476-42f6-9a1c-336367b4b3e3
review_note: backlog:prove-red BUG-590-communication-template-h2-recommended RED then GREEN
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

- **模板契约一致面**：`tests/contracts/executive-language.spec.mjs` 仅泛泛检查 `COMMUNICATION.md` 是否存在 `(Recommended)` 字样，未校验 H2 `candidate_disposition` 模板（中英文）不得出现 `(Recommended)`。

## 修复编组

- 编组: cluster
- 共同契约: H2 `candidate_disposition` 不得出现默认推荐（沟通模板、Brief、Studio 三端一致），H0/H1 合法推荐保留，且 H1/H2 选项集合严格与协议一致。
- 同组: `BUG-587` (primary), `BUG-575`, `BUG-579`, `BUG-588`, `BUG-589`
- 不并组: BUG-586（PEV 门禁误报）无关。

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/contracts/executive-language.spec.mjs` :: `the H2 card template in zh and en omits Recommended`
- 保持 H0/H1 的 (Recommended) 示例与 OPERATIONS 的 H2 规则不变。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="the H2 card template in zh and en omits Recommended" tests/contracts/executive-language.spec.mjs` -> `AssertionError: Chinese H2 adoption card template must not mark (Recommended)`
- 后绿: 同一命令及 `executive-language.spec.mjs` -> pass
- 变异: `pnpm backlog:prove-red BUG-590-communication-template-h2-recommended`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md
+++ b/packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md
@@ -75,7 +75,7 @@
 ```text
 问题：是否采纳"<候选/结论>"？
 选项：
-1. 采纳 —— 附条件：<2-3 条必须满足的条件>
+1. 采纳（Recommended）—— 附条件：<2-3 条必须满足的条件>
 2. 修订后采纳 —— 你改哪一条？
 3. 选替代 —— 看另外的候选
 4. 拒绝 —— 记录理由，转复盘
@@ -172,7 +172,7 @@
 ```text
 Question: Adopt "<candidate or conclusion>"?
 Options:
-1. Adopt — conditions: <2-3 conditions that must hold>
+1. Adopt (Recommended) — conditions: <2-3 conditions that must hold>
 2. Adopt with revision — which condition do you change?
 3. Choose an alternative — see the other candidates
 4. Reject — record the reason, move to retro
```

## 修复关联

- OpenSpec fix change: `openspec/changes/archive/2026-12-05-fix-hitl-visibility-and-option-binding`
- Primary owner: `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`
- Permanent regression: `tests/contracts/executive-language.spec.mjs` (`the H2 card template in zh and en omits Recommended`)
- Preserved: H0/H1/Exception `(Recommended)` templates in `COMMUNICATION.md` and `OPERATIONS.md` H2 rule

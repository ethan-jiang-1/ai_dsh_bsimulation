---
status: 修就绪
opened: 2026-12-02
severity: P2
fix: none
---

# BUG-357: bsim status advice re-derives decision acceptance, so it can tell a human to record a decision the writer refuses

## 症状

<!-- 观察到的输出 vs 契约要求的输出；引用被违反的 spec/CHARTER/test 行。不在此处诊断。 -->

## 根因

**触发**：`bsim status`（→ `CURRENT.md` / compass）在一个 blocked run，或一个 candidates 路线、reviewed、H2 已记的 legacy run 上运行。

**机制**：`navigation.mjs::nextAction` 用 `state.status` / `state.phase` 的 if 链重新生成"下一步该记什么"，没有问 `ledger.mjs::decisionRejection`。两处具体的错：blocked 分支建议 `Record block_disposition block|resume|supersede`，而 writer 对 `block` 的回答是 "run is already blocked"；reviewed 分支只要 `facts.candidateDisposition` 为真就建议记 H2，而 candidates 路线在 `reviewed` 记录 H2 会被 writer 拒绝。`phaseSkill`（`:74-84`）有同一份判断。

**症状**：`bsim status` 让人执行一条 CLI 立刻拒绝的决策——与 BUG-353/337 同一契约的另一处 reader。

**边界**：`nextAction` 的 phase 文案（intake/basis/simulated/candidates/closed）不受影响；blocked 的 resume/supersede 仍须被建议。

**证伪**：反向补丁把 advice 换回 if 链，新回归必须红。

## 复现

<!-- 最小、确定、走真实入口（CLI/tarball/client）。`runtime/` 下的脚本只是便利，
     不是复现：把命令/输入写进卡里，或让永久回归测试成为复现。 -->

## 本该红的检查

<!-- P0/P1：这次漏掉了哪条检查面（空间/执行/类型/入口/断言/可见性），为什么它没红；
     没有就写 `none: this is a new face`。 -->

## 修复编组

- 编组: solo
- 共同契约: 同一份"writer 会接受什么"的谓词（`ledger.mjs::decisionRejection`）；本卡是它的第三个 reader，落地为独立 change（不与 projection-decision-authority 合并，因为它的入口是 `bsim status` 文本而非投影）
- 同组: none
- 不并组: BUG-353/337: 同一契约，但已由 `projection-decision-authority` 落地；本卡在评审中被发现、未进那一次 diff
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/navigation.spec.mjs :: a blocked run never advises block_disposition block, and a candidates-route H2 is never advised at reviewed
- 边界: `nextAction` 的六个 phase 文案与 `phaseSkill` 的映射必须保持；resume/supersede 仍须被建议。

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

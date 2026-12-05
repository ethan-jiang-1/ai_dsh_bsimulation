---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-591: 只读查看器仍可输入并发送消息：发送后只读横幅消失、会话变成 run-bound live 会话（Agent 可在旧案件上执行/写入）

## 症状

- **契约要求**：`docs/architecture/cockpit.md`（Case session binding / Limits）规定从 `Cases` 打开既有案件是**临时只读查看器**（"transient read-only viewer"），只读浏览简报与过程；「The cockpit never writes a run file」；`openspec/specs/cockpit/ui/spec.md`（"Blank historical case viewer shows read-only handoff banner instead of active progress steps"）要求该会话保持只读并显示 handoff 横幅。
- **实际观察**（真实 Chromium，2026-12-05）：
  1. `案件 → case-rich → 打开`：页面显示 `只读查看历史案件 case-rich` 横幅；但底部 composer 仍可编辑（`contenteditable=true`），输入任意文本后发送按钮从 disabled 变为 enabled。
  2. 输入 `ping` 并回车：模型立即开跑（完成后回复，`已完成`），**只读横幅消失**（banner 1 → 0），会话变成标题 `Ping`、`blank=false`、`workingDirectory=<workspace>/runs/case-rich` 的 live Lead 会话；turnTail 卡片显示 `已生成决策简报 · case-rich`。
  3. 另一次实例（`你好，只回复：收到`）同样把 viewer 变成标题 `问候回复确认` 的 live 会话；两次都落在旧案件的 run 目录上。
  4. 也就是说，「只读」只是横幅/文案；**发送入口没有被限制**，用户（或误触）可以在旧案件上启动一次完整的 Lead turn，Agent 随后可在该 run 上读/写（含 `bsim` 写命令）。
- **证据**：`runtime/explore/evidence/BUG-591/evidence.json`、`r8-3-before.png`、`r8-3-after.png`、`r8-1-viewer-send.png`。

## 根因

- 客户端把「只读查看器」实现为**展示态**（横幅 + 移除「带到对话去补齐」CTA），并没有关闭或拦截宿主 composer 的发送路径；viewer 会话仍是一个 `blank=true`、`workingDirectory=runs/<case>` 的普通 Lead 会话。发送第一条消息后 `blank` 变 false，DSH 正常启动 Lead turn，run 绑定继续生效。
- 第一轮 BUG-562 修的是 viewer 里的**写 CTA**，没有覆盖「composer 本身可发送」这条同类写入口；`docs/architecture/cockpit.md` 的只读承诺与宿主输入面之间没有强制边界。
- 必须不受影响的相邻路径：正常 live 会话的 composer 必须仍可发送；`开启全新商业推演` 仍是新推演入口；viewer 的「打开简报/决策工作台」只读浏览不变；不得禁止用户主动进入新推演（应引导到全新商业推演）。
- 证伪观察：若在只读 viewer 中 composer 不可发送（或首次发送前明确询问/拒绝并引导到新推演），且横幅保持，则本卡不成立。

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
- 编组: solo
- 共同契约: 只读 viewer 的 composer 不得把消息送进 run-bound Lead；任何「从此处继续对话」都必须显式转为新推演或用户确认。
- 不并组: BUG-562（readonly brief 的写 CTA，已修）是同类但不同入口；BUG-574（新会话继承 workingDirectory）是新建入口；BUG-579 是 HITL 可见性。

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `a read-only case viewer cannot send a message into the run-bound session`
- 保持正常 live 会话可发送、`开启全新商业推演` 可用、viewer 只读浏览不变。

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

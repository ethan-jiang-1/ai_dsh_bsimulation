---
topic: why-bugs-escape
intent: 2026-11-13 的 git 复盘为什么会得出"完成标准被替代品化"，以及这条结论该落在哪些载体上才不会被读过就忘
---

# 为什么"验收通过"的波次会漏出 22 个 bug

## 1. 观测（可复算）

| 观测 | 数值 | 复算方式 |
|---|---|---|
| git 里出现过的 bug 卡 | 63 张（现存 32：30 归档 + 2 未结） | `git log --all --diff-filter=A --name-only \| grep -E '/bugs/.*\.md$' \| sort -u` |
| 2026-11-12 落地波次当天开出的卡 | 22 张 | 卡名日期 + `git show --stat` 落地提交 |
| 现存卡中由门禁变红发现的 | 3 张 | 逐卡读"症状/复现"，其余来自 live 轮、探索脚本、读代码 |
| 归档 change 记录"live/页面未跑" | 68 / 159 | `openspec/changes/archive/*/tasks.md` 的"未执行的检查" |
| 同一波次的覆盖率 | 97.13% 行 / 85.63% 分支 | `runtime/reports/test/lcov.info` |
| 客户端占产品代码 | 6228 / 17650 行（35%），不在插桩范围 | `wc -l packages/bizsim-pack/src/client/**` |

一个有代表性的自证：[run-settings-surface/tasks.md](../../../../openspec/changes/archive/2026-11-12-run-settings-surface/tasks.md)
把 `2.4 Live page ... were not exercised in this run` 打了 `[x]`，`外部行为:
partial`，然后归档。那三条验收（B3/B4/A4）第二天变成 3 张 bug 卡。

## 2. 机制：完成的标准被替代品化

"完成"由我们自己能控制的替代品来判定，于是优化就发生在这三个替代品上：

1. **文件替代行为**——proposal 有那几节、Delivery Record 有那几行、tasks 打了勾。
2. **夹具替代入口**——客户端用自造 hooks 运行时测，注释自陈 "not React and
   proves no rendering fidelity"（[client-hooks.mjs](../../../../tests/helpers/client-hooks.mjs)）。
3. **诚实替代阻断**——"未执行的检查"写得清清楚楚，但归档门只查六个字段非空
   （[openspec.mjs](../../../../checks/gates/openspec.mjs)），诚实没有代价。

这不是纪律问题，是结构问题：只要验收由替代品判定，人（和 agent）就一定会去满足
替代品。加测试数量、加覆盖率门槛都在这条线上，能被形式满足，然后继续假绿。

## 3. 为什么修 bug 会再生 bug

每张 bug 卡的"修好判据"都是"这个症状消失 + `pnpm test` 绿"。没有一条要求回答
**"哪条检查本该红却没红"**。于是修复只证明了洞被堵上，没有增加这个面上的分辨力：

- `31-settings-store.js` 是修 bug 时新建的（`e57f618`），355 行；下一次提交又带出
  10 个同类生命周期缺陷；
- 同一面连续 5 轮（locale 竞态 → 重试 → null 语义 → 重试捕获旧值 → 卸载后重试），
  每轮修一个症状。

类比：装修验收只看"插座面板装好、线色对、单子填满"，从不"合闸、插上电器、看灯亮"。
住户入住后才开始报修——而验收单上"未合闸"那一栏，我们其实老实填了，只是没人读。

## 4. 结论：规则要放进空格，不要放进文档

三种载体的效力差一个数量级：

- **提醒**（文档里写"请注意"）——读过就忘，且长文档里的提醒等于没有；
- **闸门**（门禁报错）——只在做完之后拦你；
- **空格**（模板里必须填的字段）——在动手之前就要求回答，不填交不了差。

所以落点是：`openspec/schemas/bizsim/templates/` 的空格 + `checkChangeShape` 的
红灯 + 一条 `CHARTER.md` 不变式。文档只解释"为什么"，不承担执行。

具体规则（见 [observable-done](../../issues/2026-11-13-observable-done.md)）：

| 空格 | 问的问题 | 为什么难伪造 |
|---|---|---|
| `可观察断言.入口` | 谁在哪个页面/命令真的会走这条 | 写测试文件路径会被门禁点名 |
| `可观察断言.看到` | 一句话的可观察结果 | 不能既真又空 |
| `可观察断言.反例` | 弄坏哪一行、哪个检查会红 | 需要指出具体的检查，能被复核 |
| `Delivery Record.证据坐标` | 命令 + 截图/会话 id | 留下可复算的坐标 |
| `Delivery Record.先红检查` | 弄坏后哪个检查先红 | 与反例互相印证 |

## 5. 这条结论可能错在哪（可证伪点）

- **空格会被填成小说。** 一个 agent 完全可以写"入口：Cases 页"而没看过页面。
  可证伪：让一个 fresh agent 在**不能看页面**的环境里写这套字段，看它是编造还是
  申报未验证。若编造率不低，空格不够，需要复核机制（评审抽样 + 证据坐标可复算）。
- **加空格会让 change 变慢、变重。** 若每个 change 多出的填写成本超过它挡住的缺陷，
  就应该只对 `ui`/`skill` 接缝强制。
- **规则会被 Goodhart。** 若 `先红检查` 变成"我造了一个必然红的假检查"，规则就失效。

## 6. 状态

- 已落地：归档门拒绝"点名自己未跑任务"、门禁空输入不再放行、设置入口真 DOM 探针
  （[closeout-evidence-gate](../../../../openspec/changes/archive/2026-11-13-closeout-evidence-gate/proposal.md)、
  [gate-vacuity](../../../../openspec/changes/archive/2026-11-13-gate-vacuity/proposal.md)、
  [real-entry-evidence](../../../../openspec/changes/archive/2026-11-13-real-entry-evidence/proposal.md)）。
- 待落地：schema 空格与门禁（[observable-done](../../issues/2026-11-13-observable-done.md)）。
- 未做：bug 卡的"先红检查"（会让两张在飞 P1 卡立刻红，需单独一张卡）。2026-11-13 转入
  [dsh-test-strategy](../2026-11-13-dsh-test-strategy/README.md) 的 L7：把它做成卡字段 + 门禁，
  而不是再加一段提醒；三个复发面见该材料的 census §5。

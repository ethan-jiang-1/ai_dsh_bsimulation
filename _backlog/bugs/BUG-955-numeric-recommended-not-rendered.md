---
status: 调查中
opened: 2026-12-22
severity: P2
source: contract
fix: none
family: none
---

# BUG-955: Legal numeric ask.recommended renders raw index and loses cockpit tag

## 症状

合法的 `DECISION.json` 用数字下标 `ask.recommended: 0` 指向第一个选项。`validateBrief` 没有错误，真实 `bsim check --gate brief` 打印 PASS，`bsim brief --write` 成功；但真实 `bsim brief <run>` 的人类输出写成 `Recommended: 0`，旁边选项是无编号的 `- Defer 12 months — ...`、`- Capped pilot — ...`，读者看不出是哪一个。下标 `1` 同样原样输出 `Recommended: 1`；标签正控 `Defer 12 months` 则正常显示该名字。同一 case 的 packed decision 已正确解析为 `- Recommended: Defer 12 months`。

在真实 `buildProjection` 输出中 `ask.recommended` 仍为 `0`，但导出的 Cockpit normalizer `askOptions(brief.ask, true)` 返回 `recommended:null`，两个选项的 `recommended` 都是 `false`，因此会显示没有推荐/不给任何标签。违反 [当前 case 的 brief 源合同：非空 recommended 须命名已存在选项](../../openspec/specs/artifacts/decision-brief/spec.md#L45-L51) 以及 [已写明的 integer index 接受／解析回归](../../tests/lib/gates/brief.e2e.ts#L759-L762)（pack 同样把 index 0 解析为 label）。不是要求拒绝数字，而是要求各展示面一致地把合法引用解析成所指的选项。

## 根因

product 校验器允许 `recommended` 为在界整数或现成 label／protocol；渲染与 client 呈现各自直接消费原值，没有共享的选项解析。`brief-render.ts` 的 `renderAsk` 对 `recommended` 调 `asText`，数字直接转成 `"0"`/`"1"`。Cockpit 的 `askOptions` 先用 `ask?.recommended || null` 归一化，合法的 `0` 是 falsy 被变成 null；即使 `1` 存活，后续也只与 label 或 protocol 字符串比较，永远不把它按 `options[index]` 解引用。packed 输出的 `recommendedLabel` 已有这一解析，正控说明解析规则现成且一致。

边界：`null`/缺席推荐保持无推荐；越界 `99` 必须继续被校验器拒绝；字符串 label 与 protocol 的正常解析保持。问题只需一次解析（包含零基下标的 0）并用于 render、Cockpit tag 与 readiness 的语义，不能用 truthy/falsy 或宽松相等掩盖。未遍历 FINAL 后续文本或全部其它界面，本卡只报告实测两个面。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。探针用真实 `initRun`、frame/Basis/Scenarios/Assessment、合法 `sampleBrief` 构造 `quick_review` v12 case，`ask.recommended` 分别为整数 0、整数 1、label 字符串和越界 99；调用真实 validator/writeBrief，并由真实 CLI 另存 `brief --json`、`check --gate brief`、`brief` 与 `pack` 输出。lead 重跑探针保存于 [lead-probe-recommended.log](../../runtime/tmp/round4-hunt/report3/lead-probe-recommended.log)：

```sh
node --import tsx runtime/tmp/round4-hunt/report3/probe-recommended.ts
```

关键观测（[首轮记录](../../runtime/tmp/round4-hunt/report3/probe-recommended.log)、[CLI](../../runtime/tmp/round4-hunt/report3/cli-numeric-recommended.log)，探针本身打印的真实字段）：

```text
numeric-index-0: validationErrors=[], gateBriefOk=true, callSection 末尾 "Recommended: 0"
                 pack output 正确是 "- Recommended: Defer 12 months"
label-control:   callSection 与 pack 均为 "Recommended: Defer 12 months"
index-1:         callSection "Recommended: 1", pack 正确 "Recommended: Capped pilot"
out-of-bounds-99: validationErrors 含 ask.recommended invalid；不是被当合法
```

真实 `buildProjection` 输入另交给导出 `askOptions` 的 [result](../../runtime/tmp/round4-hunt/report3/probe-askoptions.log)：`projectionAskRecommended:0`, `briefAskRecommended:0`, `viewRecommended:null`, 两 items `recommended:false`。这证明的是实际 client normalizer 的输出，不是声称已启动浏览器截图或点击；完整 cockpit UI 文案由该 normalizer 驱动，已留归因。

## 本该红的检查

**缺失检查面：断言／跨入口渲染**。已有 validator 测试证明 integer 0 是合法，pack 测试证明它应解析成选项 label，却没有断言同一输入经 `renderAsk` 的人类文本或 `askOptions` 后指向第一项。只测 validator 接受与 packed label 通过会漏掉两个消费者。回归需同时断言 index0/index1 的 brief 文本与 Cockpit recommended item，且 null、越界、label/protocol 控制保持。

## 修复编组

- 编组: solo
- 不并组: `BUG-945` 是 panel gate 对一致结论文句的误拒；本卡是已合法 brief 的呈现索引解析。`BUG-951`/`BUG-952` 是输入准入，不涉推荐字段显示。

## 修好判据

- 永久回归：后续用真实 seeded brief（至少两选项）覆盖整数 0、1、label、protocol 和 null/越界：合法索引的 render、projection client normalizer 应指向对应选项；0 不可被 falsy 丢掉；非法 index 仍由验证器拒绝；pack 的既有解析保持。

## 红绿证据

调查中、未修；尚无 red-green 或反向补丁。以上是真实 CLI、validator 与导出的 client normalizer 动态观测，未声称实际浏览器操作。

## 修复关联

- `packages/bizsim-pack/src/lib/brief-render.ts` 的 `renderAsk`、`packages/bizsim-pack/src/client/contract/format.ts` 的 `askOptions`；对照 `packages/bizsim-pack/src/lib/pack.ts` 已存在的 resolved recommendation，以及 `brief-core.ts` / projection 的字段投影。应 sweep 其它直接读取 `recommended` 的展示消费者但不在本卡另计。尚无 fix change。

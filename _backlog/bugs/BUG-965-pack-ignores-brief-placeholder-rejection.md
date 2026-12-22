---
status: 调查中
opened: 2026-12-22
severity: P2
source: contract
fix: none
family: none
---

# BUG-965: Decision pack renders clean when brief gate rejects a FINAL placeholder

## 症状

一个真实 seeded、原本合法的 `quick_review` v12 在 reviewed→finalize→adopt 后写完 brief；仅把 `deliverables/FINAL.md` 的 `## Risks and triggers` 正文替换成 `TBD`。随后真实 `bsim check --gate brief` 失败 `FINAL section "Risks and triggers" is only a placeholder`（final gate 也失败）。同一 case 的真实 `bsim pack --json` 却输出 `{"degraded": false, "errors": []}`，`renderDecisionPack` 也 `degraded:false`，把 gate 拒绝的 FINAL 当干净完整页面。baseline 和恢复正文后二者通过，说明缺陷只在 gate-rejected FINAL 为 placeholder 的状态。

违反 [Decision pack 合同：incomplete、legacy 或 gate-rejected briefs 必须显式 degrade，且不能凭空发明值](../../openspec/specs/artifacts/decision-brief/spec.md#L99-L106)。pack 是导出给决策者的一页纸，`degraded:false` 会掩盖 FINAL 中仍为占位内容这一 gate 已知问题；本卡不是声称 `validateBrief` 本身接受该 brief（它已由 brief gate 拒）。

## 根因

`lib/pack.ts` 的 `renderDecisionPack` 通过 `validateBrief`、`briefBindingErrors` 和异常来设置 `degraded`；这些只覆盖 authored JSON 结构、绑定 digest/provenance 等。`gates/brief.ts` 的 gate 还扫描 FINAL prose 的占位 block（`FINAL section ... is only a placeholder`）和 evidence map placeholder claims，但 pack 没有执行该部分或共享其判定结果。因此 FULL brief gate 红、pack 却 green。现有注释称任意 gate 会拒的 brief 都 degrade，说明预期语义；实现不完整。

边界：合法 FINAL 和原 baseline 必须继续 `degraded:false`；真正缺失/非法 JSON、未就绪、legacy、绑定失败已有 degrade 必须保留。此处 placeholder 是 FINAL 的既有 required prose section，不是任意风格建议；不能通过再次调用外部进程或改变内容修复，只需共享 gate 的语义错误集合。若其它 brief gate 检查也未纳入 pack，应在同修 sweep，但本卡只计实际观察的 FINAL placeholder。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。探针真实 initRun(quick_review)、frame/basis/scenarios/assessment、reviewed→finalize→adopt，写 brief/FINAL 并保留 baseline，仅替换 FINAL `Risks and triggers` 为 `TBD`，调用实际 brief/final `runGate` 与 `renderDecisionPack`；另有真实 CLI log：

```sh
node --import tsx runtime/tmp/round4-hunt/report3/probe-pack-final-placeholder.ts
```

[首轮输出](../../runtime/tmp/round4-hunt/report3/probe-pack-final-placeholder.log)、[lead 重跑](../../runtime/tmp/round4-hunt/report3/lead-pack-final-placeholder.log) 与 [真实 CLI 输出](../../runtime/tmp/round4-hunt/report3/cli-pack-final-placeholder.log) 一致：

```text
A baseline: briefGateOk=true, finalGateOk=true, packDegraded=false
B Risks and triggers=TBD: briefGateOk=false ("FINAL section ... is only a placeholder"),
  finalGateOk=false, packDegraded=false, packErrors=[]
C restored: gates ok, packDegraded=false
bsim check --gate brief -> FAIL brief, 1 placeholder error
bsim pack --json -> {"degraded":false,"errors":[]}
```

fixture 只位于系统临时目录，未启动浏览器或改产品；实际 CLI 在只读 case 调用后仅写出日志审计状态（测试 fixture 可弃）。本卡不主张用户真实浏览器行为。

## 本该红的检查

**缺失检查面：跨入口一致性断言**。已有 `BUG-922` 回归只比较 pack 的 digest/binding，未把 brief gate 的 FINAL placeholder scan 输入 pack；`validateBrief` 单测不会看到 prose FINAL。回归应在 seeded 正常 FINAL 上仅改一个 required prose 到 TBD，然后断言 brief gate 失败、`bsim pack --json` 的 `degraded:true` 且 `errors` 含对应拒绝原因；valid/legacy 已有控制保持。不能只把一个内部函数返回值当完整 gate。

## 修复编组

- 编组: solo
- 不并组: `BUG-956` 是 final gate 对 Key judgments 多行占位漏检；这里 brief gate 和 final gate 都正确拒绝同一输入，独占问题是 `bsim pack` 的 degraded 状态遗漏，pack owner 与 gate owner 不同。

## 修好判据

- 永久回归：后续 pack 回归使用真实 seeded FINAL 的 required prose 变 TBD，`renderDecisionPack` 与真实 CLI 必须 `degraded:true` 并给出对应 placeholder 原因；恢复/正常 FINAL 继续 false；invalid JSON/绑定过期/legacy 的旧 degrade 保持。

## 红绿证据

调查中、未修；没有 red-green 或反向补丁。真实 gate 与 pack 动态对照及 lead 重跑见上。

## 修复关联

- `packages/bizsim-pack/src/lib/pack.ts` 的 `renderDecisionPack`（degraded/errors 聚合）；对照 `packages/bizsim-pack/src/lib/gates/brief.ts` 的 FINAL placeholder scan 与 `briefBindingErrors` 的共享使用，以及 `packages/bizsim-pack/scripts/bsim/commands/pack.ts` 的 CLI 回包。尚无 fix change。

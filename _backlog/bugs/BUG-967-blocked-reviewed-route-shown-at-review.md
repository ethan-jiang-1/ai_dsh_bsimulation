---
status: 调查中
opened: 2026-12-22
severity: P2
source: contract
fix: none
family: none
---

# BUG-967: Answered review route stays on blocked Review instead of blocked Decide

## 症状

真实 `buildProjection` 输出的一个 `reviewed` case 已经记录了 `review_route: finalize`（DEC-006），随后处于 `status:"blocked"`、`ask.hitl.type:"blocked"`。导出的 `deriveStageSpine` 仍给出 `stage.review:"blocked"`、`stage.decide:"missing"`，need 为 you。同一投影数据仅把状态恢复到未 blocked（route 仍已答）时，结果是 `review:ran, decide:active`；route 尚未回答的原始状态则是 `review:active, decide:missing`。因此错误只发生在“route 已有答案 + human block”的组合：已过 Review 的路线选择却把 Review 重新当作 blocked 活动阶段，Decide 未激活。

违反 [Decision Studio stage 合同：route 已回答时 Decide 激活、pending `blocked` 应标记**活动**阶段为 blocked](../../openspec/specs/cockpit/ui/spec.md#L188-L198)。`block` 是保留 run state 的人控状态而非撤销之前路线答案（[run protocol block 合同](../../openspec/specs/run/protocol/spec.md#L113-L120)）。这是纯展示 stage 分类错误，不声称状态机/ledger 被破坏或禁止 blocked。

## 根因

`client/contract/stage-spine.ts` 的 `currentStage` 在 `case 'reviewed'` 中把 `hitl === 'blocked'` 与 `hitl === 'review_route'`、`stopped` 一起归到 `REVIEW`，没有先看 route 是否已回答。后续步骤状态只根据 `current` 标记 `blocked`：因为 current 是 Review，Decide 被输出为 missing。问题是拦截状态覆盖了路线进度的事实，并非 `deriveStageSpine` 没有识别 blocked（它认出了）。

边界：原始 `reviewed` + `hitl:"review_route"` 仍应为 Review active；未 blocked 的已答 route 仍应为 Decide active；quick_review stress 的 review n/a/阶段映射、stopped `stop` 需保持。block + route answered 应让 Decide 为 blocked 且 Review ran；不把任何 blocked run 都归 Decide（若 route 仍开放或停在该阶段，正确活动阶段另判）。需要从真实 projection 的 decisions/hitl 共同判定而不是简单删除 blocked 分支。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。`runtime/tmp/round4-hunt/ui4/stage-reviewed-blocked.ts` 读取已存在真实 case `runtime/default-bsim-workspace/runs/case-fde-training-chengdu` 的投影并在 owned scratch copy 追加已答 `review_route finalize` 的 DEC-006、设状态 blocked/对应 HITL，再调 exported `deriveStageSpine`（实为对 `buildProjection` 输出）：

```sh
node --import tsx runtime/tmp/round4-hunt/ui4/stage-reviewed-blocked.ts
```

[首轮输出](../../runtime/tmp/round4-hunt/ui4/stage-reviewed-blocked.log) 与 [lead 重跑](../../runtime/tmp/round4-hunt/ui4/lead-stage-reviewed-blocked.log)：phase reviewed、status blocked、hitl blocked、decisions 含 DEC-006 finalize；spine 为 `frame:ran,basis:ran,simulate:ran,review:blocked,decide:missing`、need you。[对照](../../runtime/tmp/round4-hunt/ui4/stage-reviewed-blocked-controls.log)：route-finalize only 的 draft/human_review_needed 均为 `review:ran,decide:active`；原始 pending route 为 `review:active,decide:missing`，说明不是整个路由派生失败。

这是 seeded owned scratch 的合法状态组合，未声称通过真实 CLI 顺序产生该状态或实际浏览器截图；产品导出的 projection/stage 函数实际运行。该状态可由 H1 回答后进入 human block 产生，block 合同规定它只改变 control status、不撤销 state。

## 本该红的检查

**缺失检查面：状态组合/断言**。现有阶段推导测试分别覆盖 reviewed + pending route、answered finalize/adopt、answered stop 等，但没有 answered route + blocked/HITL blocked。只测正常态会让 `hitl==='blocked'` 无差别归到 Review 留绿。回归应加同一真实 shape 的 blocked 组合要求 `review:ran,decide:blocked`，并保留 pending route 仍 Review active、answered 无 blocked 仍 Decide active、stop 仍 stopped 对照。

## 修复编组

- 编组: solo
- 不并组: `BUG-958`/`959` 是 readiness 别名与 stale projection errors；本卡是已答 route 在 blocked 状态下的 stage 索引，字段与判定独立。

## 修好判据

- 永久回归：后续对真实 projection 数据做 stage 测试：answered route + status blocked/HITL blocked 断言 Decide blocked、Review ran；pending route 仍 Review active、answered 未 blocked 仍 Decide active、stopped 和其它 phase 控制保持。

## 红绿证据

调查中、未修；没有 red-green 或反向补丁。真实导出函数和投影结果见上，lead 已重跑；未声称浏览器执行。

## 修复关联

- `packages/bizsim-pack/src/client/contract/stage-spine.ts` 的 `currentStage`/`deriveStageSpine`；真实投影来自 exported `buildProjection`（`cockpit/projection.ts`），UI 合同 `openspec/specs/cockpit/ui/spec.md`。尚无 fix change。

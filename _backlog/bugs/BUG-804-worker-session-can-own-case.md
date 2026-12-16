---
status: 调查中
opened: 2026-12-16
severity: P1
fix: none
family: owner-eligibility
---

# BUG-804: 非 Lead 会话（analyst）可被 session/enter 绑定并成为案件 owner：案件永久无法通过 trace 门禁且被锁死

## 症状

`POST /bizsim/session/enter {mode:"bind"}` 不检查调用者的 preset。把一个 **analyst** 会话绑定到未认领的案件后，
下一事件触发 host 自动链接，`state.session_id` 被写成这个 worker 会话：

```text
$ RPC session/create { agentPreset: "analyst" }        → session-840f67ef-…
$ POST /bizsim/session/enter {sessionId, run:<case>, mode:"bind"} → 200
$ RPC session/prompt "只回复 ok"                        → turn 结束（触发 session-link）
$ node -e 'require("<case>/state.json").session_id'
session-840f67ef-…            # owner 是一个 analyst 会话
```

后果是**三重锁死**：

1. `bsim check <run> --gate trace` 要求 `summary.agentPreset === 'lead'`，而该案件的 owner 日志是 `analyst`
   → trace 门禁永久 FAIL（发布被阻断），且该日志的 agentPreset 不会变；
2. 新的 Lead 会话 bind 会被 400 拒绝（owner 排他，见 BUG-799），案件无法再被正常会话接手；
3. worker 会话本身没有 typed tools（可见性按 preset 隐藏），写入也被角色围栏限制在
   “assigned case lane”之外（实测 analyst 写案件外文件被拒）——它既不能干活，也不能把 owner 交出去。

## 根因

owner 写入（`packages/bizsim-pack/src/lib/trace.ts::attachSession`）与 host 自动链接
（`packages/bizsim-pack/src/host/session-link.ts`）都只检查会话 id 形状（`session-*`）与 cwd，
**不检查 `resolveCallerPreset`**。`enterSession`（`src/host/workspace.ts`）也不检查 preset。
而产品的其它地方都以 Lead preset 为前提：typed tools 可见性、case anchor、trace 门禁。
于是 owner 资格判定（“谁能拥有案件”）与 owner 使用判定（“谁能写案件”）用了两套前提。

边界（必须不受影响）：正常 Lead 会话认领不变；subagent 子会话（裸 UUID）继续跳过；
view 会话继续不能拥有（BUG-802）；显式 takeover（BUG-799 的修复路径）只允许 Lead。

## 复现

```sh
pnpm -s exec tsx runtime/e2e/probes/campaign-worker-owner.ts
# 现网输出：enter(bind, analyst) 200 … / {"owner":"session-840f67ef-…","isWorkerSession":true}
node packages/bizsim-pack/scripts/bsim/cli.mjs check <case> --gate trace
# 现网（实测 2026-12-16）：
# FAIL trace
#   - session preset analyst, expected lead
#   - lead tool face missing: ask_user_question
#   - lead tool face missing: present
#   - lead tool face missing: analyst / critic / panelist / validator
```

## 本该红的检查

- `tests/lib/host/host-session-link.spec.ts` 只覆盖“裸 UUID 子会话跳过”，未覆盖“`session-*` 的非 Lead preset”；
- `tests/lib/evidence/trace.spec.ts` 断言 trace 门禁要求 lead，但没有把“owner 写入必须同时保证 lead”作为契约测；
- owner 资格（view/worker/lead）分散在三个 writer 里，没有一张统一矩阵。

## 修复编组

- 编组: cluster
- 共同契约: 案件 owner 资格是**单一判定**：只有 Lead preset、非 view、非 subagent 的活动会话可以成为 owner；所有 writer（`attachSession`、`session-link`、`enterSession`）共用它。
- 同组: BUG-802（view 会话可拥有）、BUG-799（owner 无出口）
- 不并组: BUG-801（view 写入围栏）、BUG-803（owner 兜底 vs reset）

## 修好判据

- 永久回归: `tests/lib/host/host-session-link.spec.ts` :: a non-Lead named session cannot become a case owner through enter or the auto-link
- 必须保持绿色：Lead 认领、裸 UUID 跳过、view 拒绝、trace 门禁的 lead 断言、takeover 路径。

## 红绿证据

（待修复；卡为 `调查中`，只记录已观察事实。）

## 修复关联

`packages/bizsim-pack/src/lib/trace.ts`（`attachSession`）·
`packages/bizsim-pack/src/host/session-link.ts`（自动链接）·
`packages/bizsim-pack/src/host/workspace.ts`（`enterSession`/`validateEnterTarget`）·
`packages/bizsim-pack/src/host/typed-tools.ts`（`resolveCallerPreset`，可复用的判定）·
`packages/bizsim-pack/src/lib/gates/trace.ts`（preset 断言）·
`tests/lib/host/host-session-link.spec.ts`。

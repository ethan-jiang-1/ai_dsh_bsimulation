---
status: 调查中
opened: 2026-12-16
severity: P1
fix: none
family: none
---

# BUG-803: session/enter reset 之后 owner 兜底让旧案件继续生效：cwd 是工作区、案件锚点/typed tools 仍指向旧案，写路径分裂

## 症状

会话先绑定案件、再由宿主执行 `POST /bizsim/session/enter {mode:"reset", workspace:…}`（离开案件、回到项目根）后，
**下一轮模型请求处于分裂状态**：

```text
reset → 200 {"run":null,"reset":"/…/reset-ws"}
state.session_id 仍 = session-c74cee26…（reset 不清 owner）

下一轮 request：
  Current working directory: "/…/reset-ws"                 # DSH 认为在工作区
  [BizSim Case Anchor] run=case-reset-case | phase=intake …  # pack 认为还在旧案
  tools: ["bizsim_calc","bizsim_check","bizsim_state"]       # typed tools 仍可见
  bizsim_state 返回 run_dir="/…/reset-ws/runs/case-reset-case"   # 工具作用于旧案
```

即：会话已经离开案件，但案件锚点、typed tools 和工具作用域仍指向旧案；
相对路径的写入又落在工作区（进一步叠加 BUG-800 的围栏缺口）。模型会同时看到两个工作目录。

同一机制的第二处（同一契约）：**分叉一个被拥有的案件会话**时，分叉的日志里带着
`workspace-root/change`（cwd 提醒也是案件），但 `activeLeadCaseDirOf` 的 owner 检查
（`owner !== sessionId`，owner 是父会话）把它判成 null → 分叉的请求只有 22 个工具、没有 bizsim_*、没有 case anchor；
把 owner 清空后同一分叉立刻拿到 `bizsim_calc/check/state` 并成功调用 `bizsim_state`（实测
`runtime/e2e/probes/fork-unowned.ts`；未清 owner 的对照是 `fork-two-turns.ts`，header `bizsim: []`）。
分叉因此停在一个“cwd 是案件、工具/锚点却说不是案件”的中间态（与 reset 完全同构）。

## 根因

`packages/bizsim-pack/src/host/workspace.ts` 的 `activeLeadCaseDirOf` 用
`resolveRunForSession(session, { allowSingle: false })` 解析案件，而后者在“没有绑定”时会做 **owner 兜底**：

```text
runs = runsIn(workspace).cases
for (candidate of runs) if (sessionOwnerOf(candidate) === sessionId) return candidate
```

`mode:"reset"`（`resetSessionWorkspace`）只把 working directory 移回工作区，**不清 `state.session_id`**；
于是 owner 兜底立刻把旧案重新算成“活跃案件”。同一个兜底也是 BUG-794（恢复旧会话时 cwd 与案件不一致）
与 BUG-802（只读会话可成为 owner）能生效的机制：owner 被当作“绑定”的代理信号，但它与
`workingDirectory.get(session)` 并不等价。

边界（必须不受影响）：resume 旧会话时 owner 兜底仍需让案件可见（BUG-794 的修复可能改为显式重入，
但本卡不要求改兜底语义）；`reset` 必须真正“离开案件”。显式 takeover（BUG-799）另走确认路径。

## 复现

```sh
pnpm -s exec tsx runtime/e2e/probes/campaign-reset.ts
pnpm -s exec tsx runtime/e2e/probes/fork-two-turns.ts   # 分叉（owner 保留）→ 无 bizsim 工具
pnpm -s exec tsx runtime/e2e/probes/fork-unowned.ts     # 清空 owner 后分叉 → 工具出现并成功调用
# 现网输出（关键行）：
#   linked owner true
#   reset { status: 200, text: '{"run":null,"reset":"…/reset-ws"}' }
#   state owner session-c74cee26-…
#   tools: ["bizsim_calc","bizsim_check","bizsim_state"]
#   ctxMsgs: "[BizSim Case Anchor] run=case-reset-case | …" + Current working directory "…/reset-ws"
#   bizsim_state 返回 run_dir="…/reset-ws/runs/case-reset-case"
```

最小判定：reset 返回 `run:null` 且 cwd 变为工作区，但下一轮 `request/header.tools` 仍含 typed tools 且
case anchor 出现；`bizsim_state` 仍解析旧案。

## 本该红的检查

- `tests/lib/host/host-workspace.spec.ts` 里 `resolveRunForSession` 的 owner 兜底与 reset 各自有测试，
  **没有“reset 之后 activeLeadCaseDirOf 必须为 null”** 的联合断言；
- `tests/lib/host/host-typed-tools.spec.ts` 的可见性矩阵没有 reset/leave 这一态；
- 升级验收把 reset 当宿主内部动作，没有走真实 turn 检查模型可见面。

## 修复编组

- 编组: cluster
- 共同契约: “活跃案件”必须由**当前有效工作目录**决定；owner 只能作为恢复旧日志时的显式重入依据，不能在 reset/离开后继续把旧案当活跃。
- 同组: BUG-794、BUG-799
- 不并组: BUG-801（view 写入）、BUG-800（受保护路径解析域）

## 修好判据

- 永久回归: `tests/lib/host/host-workspace.spec.ts` :: after reset the active Lead case is null even when the run still records this session as its owner
- 必须保持绿色：resume 旧会话的案件可见性（BUG-794 的修复形态）、owner 写入口径（BUG-799/802）、正常 bind 的 typed tools。

## 红绿证据

（待修复；卡为 `调查中`，只记录已观察事实。）

## 修复关联

`packages/bizsim-pack/src/host/workspace.ts`（`activeLeadCaseDirOf`/`resolveRunForSession` 的 owner 兜底，`resetSessionWorkspace`）·
`packages/bizsim-pack/src/host/typed-tools.ts`（`isLeadActiveCase`/`isLeadCaseEntryReady`）·
`packages/bizsim-pack/src/host/case-anchor.ts`（anchor 读 `activeLeadCaseDirOf`）·
`tests/lib/host/host-workspace.spec.ts` · `tests/lib/host/host-typed-tools.spec.ts`。

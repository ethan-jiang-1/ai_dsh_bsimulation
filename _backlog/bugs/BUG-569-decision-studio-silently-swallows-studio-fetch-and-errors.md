---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-569: Decision Studio 静默吞掉 detail=studio 请求失败与 studio.errors，专家矩阵/What-If 消失且无任何报错提示

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Decision Studio renders evidence visuals, provenance hover, and read-only What-If"）与 `openspec/specs/cockpit/projection/spec.md` 规定当可视化投影加载失败或部分数据降级时，界面必须向用户如实提示降级/异常，不得静默伪装为空数据。
- **实际观察**（核对 `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs:164, 279-308` 并用真实 `case-rich` 投影 + `detail=studio` HTTP 500 故障注入验证）：
  - `DecisionView` 发起 `useStudio(key)` 请求 `/bizsim/projection?...&detail=studio`，但**完全忽略了 `studioView.error` 与 `studioView.loading`**，只将 `studioView.data` 透传给 `decisionDocument`。
  - `decisionDocument` 第 164 行仅检查基础投影的 `p.errors && p.errors.length`，**完全忽略 `studio.errors`**（如 `basis/basis.json`、`scenarios/model.json`、`panel/verdicts/*.json` 读取失败）。
  - 结果：当 `detail=studio` 接口返回 HTTP 500/400 或内部文件损坏时，Decision Studio **没有任何错误或降级横幅**；独立专家评审团矩阵、What-If 交互试算器、情景矩阵与 `BasisRefChip` 悬浮溯源卡全部静默消失，Hero 区域的「决策偏好（Criteria）」直接显示 **`无`（`none`）**，误导决策者以为该案件根本没有专家评审、情景矩阵或决策标准。

## 根因

- **Trigger**：`DecisionView` 挂载时 `/bizsim/projection?...&detail=studio` 请求返回非 2xx / 网络错误，或响应体 `studio.errors` 非空。
- **Mechanism**：`surfaces/decision-studio.mjs`（`DecisionView`）未把 `studioView.error` / `studioView.loading` 传入 `decisionDocument`，且 `decisionDocument` 未汇总 `studio.errors` 触发降级提示横幅，导致整个 Studio 层的故障与错误数组被静默吞噬。
- **Boundary**：`detail=studio` 正常返回且 `studio.errors` 为空时不得显示错误横幅；当案件确实不包含 `model.derived` 时 `WhatIfLab` 仍须安静隐藏（`docs/architecture/cockpit.md`）。
- **Falsifier**：基础 `/bizsim/projection` 返回 200（`case-rich`）而 `detail=studio` 返回 HTTP 500（或返回 `errors: ["panel/verdicts/cfo.json: ..."]`）时渲染 `DecisionView`：修复前 `bsim-state--error` 不存在且 Criteria 显示 `无`；修复后页面显式展示 Studio 加载失败/降级提示。

## 复现

1. 用真实 `case-rich` 的基础投影响应（200 OK），配合 `fetch` 拦截让 `/bizsim/projection?...&detail=studio` 返回 `HTTP 500`。
2. 渲染 `DecisionView`（React 客户端挂载或浏览器打开非空会话的 `决策` 标签页）。
3. 观察 DOM：无 `.bsim-state--error` 提示，专家矩阵与 What-If 消失，`决策偏好（Criteria）` 显示 `无`。

## 本该红的检查

- **断言 / 故障注入缺口**：`tests/contracts/cockpit-studio*.spec.mjs` 未对 `detail=studio` HTTP 500 失败或 `studio.errors` 非空场景断言降级/错误横幅。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none

## 修好判据

- 永久回归: 待定（`detail=studio` 请求失败或 `studio.errors` 非空时，`DecisionView` 显式渲染降级/错误提示，不伪装为空数据）

## 红绿证据

- 先红: 待补
- 后绿: 待补
- 变异: 待补

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`
- `packages/bizsim-pack/src/client/studio-store.mjs`
- `packages/bizsim-pack/src/cockpit/studio.mjs`

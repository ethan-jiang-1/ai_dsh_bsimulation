# Tasks

## 1. 规则与回归

- [x] 1.1 `tests/contracts/dsh-slot-runtime.vitest.ts`：新增「待答 HITL 并存时点不到 draft CTA」回归，先在旧条件上跑红
- [x] 1.2 `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`：渲染条件改为 `canDraft && !pendingHitl`
- [x] 1.3 原 BUG-712 回归 fixture 移到 `simulated`（无自动 `frame_run` 待答），继续覆盖 CTA 本身
- [x] 1.4 `specs/cockpit/ui/spec.md`：MODIFIED requirement + 新 Scenario「One next step while a HITL answer is pending」

## 2. Sighting

- [x] 2.1 Real entry: `tests/contracts/dsh-slot-runtime.vitest.ts` 在真实 `SlotTestRuntime` + 真实 `in-memory` 路由上驱动右栏 `sidebar.right.pane.tab`，断言待答 HITL 时 draft CTA 不存在、HITL 路径仍在（活体目视留给 CI 的 `dom-smoke`）
- [x] 2.2 Falsifier: 把渲染条件改回 `canDraft` → `the not-ready card offers one next step` 必须红；已实测红→绿

## Delivery Record

- 外部行为: 未就绪简报卡片在存在待答 HITL 时不再渲染 draft CTA，只保留 HITL 回答路径
- 影响面: `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`, `tests/contracts/dsh-slot-runtime.vitest.ts`, `checks/mutants/baseline.json`, `checks/release/artifact-manifest.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: 客户端渲染条件 / 交互竞争
- 选层理由: 真实槽位运行时（`SlotTestRuntime` + 真实 `in-memory` 路由）是唯一能同时看见投影 `ask.hitl` 与卡片渲染的确定性接缝；比它更低的一层（组件单测）会绕过投影，看不见「有没有待答」
- 台阶: n/a
- 实际跑了什么: `pnpm exec vitest run tests/contracts/dsh-slot-runtime.vitest.ts`（规则回退时 1 failed，恢复后 5 passed）
- 证据坐标: 见上一条命令输出
- 先红检查: `AssertionError: a pending HITL must not compete with the draft CTA: expected <button …> to be null`
- 未执行的检查: `pnpm verify`（完整，含 pack-install）、`pnpm test:page`（DOM 几何；本次只做减法未新增元素）

## Deviation Register

- 2.1 未在真实浏览器里目视确认：本次改动是无待答 HITL 时不渲染按钮，槽位回归已覆盖该断言；
  目视确认留给 `pnpm test:page` 的 CI 面（本次未跑，已在上方列出）。

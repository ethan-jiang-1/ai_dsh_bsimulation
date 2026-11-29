---
status: 修就绪
opened: 2026-11-29
severity: P1
fix: none
---

# BUG-321: QuickstartDock 读取 remote.agentPresets 触发 Cordis without inject 并崩溃进 SlotErrorBoundary

## 症状

在 66 插件真实 DSH Web + BizSim 整机装配（`pnpm test:client:whole`）中，挂载在 `conversation.input.dock` 槽位的 `<QuickstartDock>` 在首次渲染时抛出 `Error: cannot get property "remote.agentPresets" without inject` 并崩溃落入 `SlotErrorBoundary`，导致空白 Lead 会话的快速开始提示栏无法渲染；违反客户端零异常挂载与 `QuickstartDock` 在空白 Lead 会话可用契约（见 [dsh-whole-client.vitest.ts](../../tests/contracts/dsh-whole-client.vitest.ts) 与 `openspec/specs/cockpit/spec.md`）。

## 根因

- **机制**：在真实 Cordis 宿主装配下，[registration.mjs](../../packages/bizsim-pack/src/client/registration.mjs) 中的 `resolveRemote` 调用 `ctx.get('remote')` 获取受 Cordis `inject` 守卫的代理对象并传给 `<QuickstartDock>`；[quickstart.mjs](../../packages/bizsim-pack/src/client/surfaces/quickstart.mjs) 的 `readHostDefaultPreset` 直接读取嵌套属性 `remote.agentPresets` 时，Cordis 代理校验 `remote.agentPresets` 未在插件 `inject` 中声明而抛出 `Error: cannot get property "remote.agentPresets" without inject`。
- **Boundary**：未提供 `remote.agentPresets` 服务的最小宿主的降级路径（返回 `undefined`、静默跳过默认 preset 读取）以及 [cockpit-expert-onboarding.spec.mjs](../../tests/contracts/cockpit-expert-onboarding.spec.mjs) 中的 4 重隔离守卫不得退化。
- **证伪条件**：在 `QuickstartDock` 中改为通过 `ctx.get('remote.agentPresets')` 或显式可选 `inject` 解析并在 `pnpm test:client:whole` 中断言无 `SlotErrorBoundary` 崩溃，若报错消失则证实根因。

## 复现

```sh
source tools/dev/env.sh && pnpm test:client:whole
```

观察 stderr 输出：
`slot entry crashed in 'conversation.input.dock': Error: cannot get property "remote.agentPresets" without inject`（指向 `readHostDefaultPreset` / `QuickstartDock`）。

## 本该红的检查

- **漏掉的检查面**：执行面 / 宿主集成面。此前 12 个 `hooksRuntime` 客户端测试套件均使用手写纯 JS 对象作为 `ctx` stub，未经过真实 Cordis 的 `inject` 代理访问守卫，也没有装配 66 个 DSH Web 插件；接入真实 `TestClient.start` 整机测试（`tests/contracts/dsh-whole-client.vitest.ts`）后立即暴露此缺陷。

## 修复编组

- 编组: solo

## 修好判据

- `<QuickstartDock>`（`registration.mjs` / `quickstart.mjs`）通过符合 Cordis `inject` 语义的方式安全读取可选 `remote.agentPresets`，在真实 66 插件宿主与最小无 `remote` 宿主下均不抛 `without inject`；
- `pnpm test:client:whole` 挂载与重挂载全程零 `SlotErrorBoundary` 崩溃，且 `pnpm verify` 与 `pnpm test:coverage` 全绿。
- 永久回归: tests/contracts/dsh-whole-client.vitest.ts :: mounts the composed 66-plugin roster, switches locale live, opens Cases, asserts zero unmatched RPCs, and disposes/remounts cleanly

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

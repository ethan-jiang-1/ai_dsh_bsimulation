---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-558: 运行设置自定义 DshInput 嵌套双层边框与 padding 导致内层 input 溢出 32px 容器并出现双框

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Client uses DSH native primitives, brand identity, and accessible responsive layout"）要求客户端原生复用 DSH `Input` 原语且视觉无嵌套破坏与几何裁切。
- **实际观察**（真实 Chromium 访问 `http://127.0.0.1:3132` 隔离 dev GUI，实测运行设置面板「自定义」文本框计算几何）：
  - 在右栏 `BizSim Cockpit` → `设置` 点击 `自定义`（`pace` / `evidence` / `output` 任意一组），文本框渲染出明显畸形的「框中套框」并伴随上下裁切：
    - 外层 `<span class="_wrap_14sgc_1 bsim-input">`：`height: 32px`，`border: 1px solid rgba(0, 0, 0, 0.1)`，`padding: 6px 10px`（可用内容高度仅 `18px`）。
    - 内层 `<input class="_input_14sgc_25">`：`height: 31.39px`（直接撑爆 `18px` 内部高度！），且再次叠加上 `border: 1px solid rgba(0, 0, 0, 0.1)` 与 `padding: 6px 8px`。

## 根因

- **Trigger**：用户在运行设置面板选择任一分组（`档位` / `证据` / `交付`）的 `自定义` 选项，挂载 `DshInput`。
- **Mechanism**：DSH 原生 `Input`（`vendor/dsh/packages/client/ui-primitives/src/Input.tsx` + `Input.module.css`）外层渲染自带 `height: 32px; border: 0.5px solid ...; padding: 0 8px` 的 `<span className={clsx(css.wrap, className)}>`, 内层为无边框 `<input className={css.input}>`。但 `surfaces/settings.mjs:70-73` 给 `DshInput` 传入 `className: 'bsim-input'`（外层 span 叠了 `.bsim-input` 的 `padding: 6px 10px`），同时 `shell.mjs:193` 的宽泛后代选择器 `.bsim-field input { border: 0.5px solid ...; padding: 6px 8px; }` 穿透命中了内层原生 `<input>`，导致内外两层各带一套边框与 padding，内层 `31.4px` 溢出外层 `32px` 盒模型。
- **Boundary**：无原语环境下的纯 `<input className="bsim-input">` fallback 仍需保留正常边框与内边距；`Cases` 搜索框中的 `DshInput` 不受负面影响。
- **Falsifier**：在真实 DSH 浏览器打开 `BizSim Cockpit` → `设置` → 点击 `自定义`，检查 `.bsim-field` 内 `<input>` 的计算样式与几何：修复前内层 `<input>` 有 `1px` 边框且高度 `31.39px` 超过外层可用内容高 `18px`；修复后内层 `<input>` 无多余边框（`0px`）、不溢出外层 `32px` 容器，视觉单框对齐。

## 复现

1. 启动隔离 dev GUI：`bash tools/dev/gui.sh --json`。
2. 浏览器打开 dev GUI → 右栏 `BizSim Cockpit` → `设置` → 点击 `档位` 组的 `自定义`。
3. 检查 DOM 计算样式与 `getBoundingClientRect()`：
   - 外层 `span._wrap_14sgc_1.bsim-input`：`height=32, border="1px solid rgba(0, 0, 0, 0.1)", padding="6px 10px"`。
   - 内层 `input._input_14sgc_25`：`height=31.39, border="1px solid rgba(0, 0, 0, 0.1)", padding="6px 8px"`。

## 本该红的检查

- **入口 / 空间缺口**：`probes/e2e/dom-replay.mjs` 的 DOM 几何测试未渲染运行设置自定义输入框，也未在真实 DSH `Input` 原语结构下断言嵌套边框与子元素溢出。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none

## 修好判据

- 永久回归: 待定（真实 DSH `Input` 原语下 `.bsim-field` 自定义输入框仅单层边框且内层 `<input>` 高度严格位于外层容器内容盒内）

## 红绿证据

- 先红: 待补
- 后绿: 待补
- 变异: 待补

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/settings.mjs`
- `packages/bizsim-pack/src/client/shell.mjs`
- `vendor/dsh/packages/client/ui-primitives/src/Input.tsx`

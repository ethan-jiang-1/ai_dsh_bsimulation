---
status: 调查中
opened: 2026-11-27
severity: P1
fix: none
---

# BUG-300: 正式探针 dsh-page.mjs、journey.mjs(J1/J2) 与 cockpit-shot.mjs(--view process) 在 HEAD 上失败

## 症状

在二轮验收中直接运行仓库当前 `HEAD` 自带的全部正式实页 E2E 探针时，三条核心探针均失败：

1. **`DSH_BIN="$(whence -p dsh)" node probes/e2e/dsh-page.mjs`** 退出码 `1`：
   `error: "the pane add-tab button (data-dockkit-add-tab) was not found; the BizSim guide entry is unreachable"`。
   原因是 `cecdb431` 让 `CaseProgressDock` 共享 `useOneShotAutoOpen`，在 `--new-session --bind-recent` 后自动把 `BizSim` 标签与 `开始` 标签一同开出，DSH 宿主（`TabPanel.tsx` `canAddTab`）因此在标签栏隐藏 `+` (`[data-dockkit-add-tab]`) 按钮。
2. **`node probes/e2e/journey.mjs` (`J1` / `J2`)** 失败：
   - `J1`: `focusSection('简报') -> focusTab('BizSim')` 调用 `clickExact('BizSim')`，误匹配左上角品牌文本 `'BizSim'`，而不是右侧 Start 引导卡 `'BizSim Cockpit'`，随后在 `waitFor('cockpit shell')` 超时 `15000ms`；
   - `J2`: `shellText('cases')` 查询 `[data-bizsim-shell="cases"]`，但 `Cases` 面板根节点 `<section class="bsim-cases-page">` 从未带该属性，导致明明页面可见 `待你决定` / `进行中` / `已关闭`，`J2` 却全判未找到；
   - （同时 `J3..J10` 等还受产品 `BUG-294` 阻塞。）
3. **`node probes/e2e/cockpit-shot.mjs --view process --dark`** 失败：
   控制台输出 `section view: no-seg-tab:process`，因为探针点完左侧 `Cases` 后停在全宽 `Cases` 页面并未点开右侧栏 `BizSim Cockpit` 面板就去点 `.bsim-seg-tab`。

## 根因

- **Trigger → Mechanism → Symptom**: `9d145981` 修复 `BUG-290` 时主要依赖静态 AST/文本检查与部分局部执行，未端到端整套实跑 `dsh-page.mjs`、`journey.mjs J1..J19` 与 `cockpit-shot.mjs --view process`；加之同批合入 `cecdb431`（`BUG-281`）改变了右侧栏初始已开标签组合，暴露了 `page-replay.mjs` 对 `[data-dockkit-add-tab]`、`journey.mjs` 对 `'BizSim'` / `[data-bizsim-shell="cases"]` 以及 `cockpit-shot.mjs` 对视图跳转的前提假设失准。
- **Adjacent boundaries**: 探针适配不得降低原本覆盖的任何真实门禁检查：必须同时支持「已有 `开始` 标签直接点击切换」与「需点 `+` 打开引导」两种宿主标签状态，且须验证 `Cases` 真实 `.bsim-cases-page` 容器而非靠兜底 `document.body`。
- **Falsifiable observation**: 运行 `dsh-page.mjs`、带有效活跃会话或修复 `BUG-294` 后的 `journey.mjs` `J1..J19`、以及 `cockpit-shot.mjs --view cases|process|settings` 均返回真实截图与退出码 `0`。

## 复现

```sh
DSH_BIN="$(whence -p dsh)" node probes/e2e/dsh-page.mjs --out runtime/e2e/audit-r2/wave1/dsh-page/replay.png
node probes/e2e/journey.mjs --url "$GUI_URL" --cdp http://127.0.0.1:9372 --workspace "$PROJECT" --only J1,J2
node probes/e2e/cockpit-shot.mjs --workspace "$RUN" --view process --dark --out runtime/e2e/audit-r2/wave1/shots/process-dark.png
```
实测结果证据：`runtime/e2e/audit-r2/wave1/dsh-page/report.json`、`runtime/e2e/audit-r2/wave1/journey/report.json`、`runtime/e2e/audit-r2/wave1/wave1-summary.json`。

## 本该红的检查

- `probes/e2e/` 探针仅由人工或重型端到端流程按需跑，`pnpm verify:fast` 与 `tests/checks/e2e/probes-ia.test.mjs` 只做静态选择器/文案匹配而不启真实 Chrome + DSH，因而上述 3 个运行期选择器错配未能自动拦截。

## 修复编组

- 编组: solo
- 不并组: 属于 `probes/e2e/` 测试探针自身与现行宿主 DOM 同步契约。

## 修好判据

- `DSH_BIN="$(whence -p dsh)" node probes/e2e/dsh-page.mjs`、`node probes/e2e/cockpit-shot.mjs --view cases|process|settings` 与 `journey.mjs`（至少 `J1`/`J2`/`J11`/`J16`/`J18` 不依赖产品阻塞用例及全套联调后 `J1..J19`）全部实机通过。
- 永久回归: `probes/e2e/dsh-page.mjs` :: `real DSH web page opens Start guide, BizSim Cockpit, and Cases cleanly on HEAD`

## 红绿证据

- 待修复阶段补齐。

## 修复关联

- `probes/e2e/page-replay.mjs`
- `probes/e2e/dsh-page.mjs`
- `probes/e2e/journey.mjs`
- `probes/e2e/cockpit-shot.mjs`

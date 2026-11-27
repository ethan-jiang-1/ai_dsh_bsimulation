---
status: 调查中
opened: 2026-11-27
severity: P1
fix: none
---

# BUG-302: E2E 探针 journey (J4/J5/J9/J13) 与 cockpit-shot 在 HEAD 契约漂移或静默假绿

## 症状

在 `HEAD` 对正式 E2E 探针执行完整验证时，`probes/e2e/journey.mjs` 与 `probes/e2e/cockpit-shot.mjs` 存在多处探针回归或静默假绿问题：

1. `journey.mjs` `J4 (blocked-brief)` 与 `J5 (reviewed-hitl)` 失败：`no answer control` 断言 `[data-bizsim-shell="cockpit"] .bsim-doc button` 数量为 `0`，但在最新 UI 中 `EvidenceFooter` 会在 `.bsim-doc` 内渲染 `BASIS.md` / `SCENARIOS.md` / `ASSESSMENT.md` / `PANEL.md` 按钮，恒定返回 `4`；
2. `journey.mjs` `J9 (final-containment)` 失败：仍断言符号链接 `deliverables/FINAL.md` 场景下 `FINAL link present`，而 `BUG-298` 修复后 `finalExists === false` 时已正确隐藏 `FinalLink`；
3. `journey.mjs` `J13 (settings-write)` 失败：`clickExact('快 — 半天～1 天，直接判断')` 使用 `(el.innerText || '').trim() === wanted` 精确等值匹配 `<label class="bsim-choice">`，与多 `<span>` + CSS 布局下的 `innerText` 格式不一致导致匹配返回 `false`；
4. `cockpit-shot.mjs --workspace runs/<slug> --view brief|process|settings|decision`：文件头注释示例传入 `runs/<slug>`，脚本却用 `path.basename(workspace)` 去匹配工作区名称（实际 DSH 工作区名是项目目录如 `W1 Probe Project` 而非 `case-rich`），导致 `workspace: no-item`、`right sidebar: no-toggle`、`extra view: no-bizsim-entry`，脚本却**退出码为 `0`**，把未选工作区的空白页当成 `brief.png` 证据输出。

## 根因

二轮修复（`BUG-298`、`BUG-300` 等）更新了产品 DOM 结构（`EvidenceFooter`、缺失/越权隐藏 `FinalLink`、`SettingsGroup` 选项标签布局），`probes/e2e/journey.mjs` 中的 `J4`/`J5`/`J9`/`J13` 未同步跟进；同时 `probes/e2e/cockpit-shot.mjs` 未将 `runs/<slug>` 解析回上层项目工作区路径，也没有在工作区选择或入口打开失败时设置非零退出码。

## 复现

```sh
# 1) 运行 journey（可见 J4/J5/J9/J13 失败）
node probes/e2e/journey.mjs --url "$GUI_URL" --cdp http://127.0.0.1:$CDP --workspace "$PROJECT" --out runtime/e2e/journey

# 2) 按文件头文档运行 cockpit-shot --view brief（可见输出 no-item / no-bizsim-entry 却退出 0）
node probes/e2e/cockpit-shot.mjs --workspace "$PROJECT/runs/case-rich" --dsh-home "$HOME" --view brief --out runtime/e2e/brief.png
```

实测证据：`runtime/e2e/audit-r3/wave1/journey/report.json`、`runtime/e2e/audit-r3/wave1/shots/brief.json` 与 `runtime/e2e/audit-r3/wave1/shots/brief.png`。

## 本该红的检查

`probes/e2e/journey.mjs` 与 `probes/e2e/cockpit-shot.mjs` 为浏览器探针，未纳入 `pnpm verify:fast` 无模型静态检查；`tests/checks/e2e/` 对新按钮选择器和 `cockpit-shot` 工作区解析与失败退出码缺少契约覆盖。

## 修复编组

- 编组: solo
- 共同契约: E2E 探针（`journey.mjs` 与 `cockpit-shot.mjs`）必须匹配当前客户端 DOM 与交互契约，并在找不到目标工作区或入口时显式失败而非退出 0。
- 同组: none

## 修好判据

- 永久回归: `tests/checks/e2e/probes-ia.test.mjs :: journey J4/J5/J9/J13 selectors and cockpit-shot run-path workspace resolution match HEAD`（并实跑 `journey.mjs` 全绿、`cockpit-shot --view cases|brief|process|settings|decision` 真实截到目标页面）。

## 红绿证据

- 先红: `node probes/e2e/journey.mjs --only J4,J5,J9,J13` -> 4 journeys fail (`no answer control: 4`, `FINAL link present: false`, `pace option clicked: false`)
- 后绿: pending fix
- 变异: pending fix

## 修复关联

- `probes/e2e/journey.mjs`
- `probes/e2e/cockpit-shot.mjs`
- `tests/checks/e2e/probes-ia.test.mjs`

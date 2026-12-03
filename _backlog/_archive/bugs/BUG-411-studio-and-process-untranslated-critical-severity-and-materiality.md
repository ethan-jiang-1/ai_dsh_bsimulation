---
status: 已修
opened: 2026-12-03
severity: P2
fix: cockpit-ui-state-routing-and-bilingual-copy
review: agent
reviewed: 2026-12-03
reviewer: subagent:631155ee-b3b3-4daa-a18f-a6a36a94fcec
review_note: C7b cockpit-ui-state-routing-and-bilingual-copy verified on 30a41ea0: 170/170 client tests + 126/126 bilingual tests PASS, backlog:prove-red RED->GREEN PASS, verify:fast 21/21 PASS, independent read-only review PASS
---

# BUG-411: Decision Studio, BasisRefChip, and Process PEV render hardcoded English (critical)/minor/major/critical and raw materiality enums

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C8（`runtime/explore/c8-r2-2026-12-02/`）。注：区别于 `BUG-352`（仅覆盖 `hitl.*` 决策字典）。

## 症状

三处客户端 UI 直接渲染硬编码英文或裸下划线后端枚举值，违反 `CHARTER.md` §10 与 `docs/architecture/cockpit-copy.md`：
1. **Decision Studio**（`surfaces/decision-studio.mjs:214`）：硬编码 `' (critical)'`，中文渲染 `"B2B 续约率缺失 (critical) — ..."`（而 `process.mjs:206` 已用 `tr(t, 'process.critical')` 渲染为 `关键`）。
2. **BasisRefChip hover card**（`surfaces/charts.mjs:85`）：直接拼接后端闭集枚举 `item.materiality`（`decision_critical` / `scenario_material` / `supporting`），中文渲染 `"重要度: decision_critical"`（英文也为裸下划线值）。
3. **Process PEV**（`surfaces/process.mjs:183, 187`）：硬编码 `' minor / ' + ... + ' major / ' + ... + ' critical'` 与裸 `item.severity`，中文渲染 `"PEV-1 · 发现 4 (1 minor / 2 major / 1 critical)"` 与 `"F-1 critical — ..."`。

预期行为出处：`CHARTER.md` §10、`docs/architecture/cockpit-copy.md` 规则 1 & 5。

## 根因

- **trigger**：在中文或英文界面渲染 Decision Studio 关键缺口、`BasisRefChip` 悬浮卡重要度或 Process PEV 严重度统计与条目。
- **mechanism**：`surfaces/decision-studio.mjs` 硬编码 `' (critical)'`、`surfaces/charts.mjs` 直接拼接裸枚举 `item.materiality`、`surfaces/process.mjs` 硬编码 `' minor / ... major / ... critical'` 与裸 `item.severity`，未通过 `tr(t, ...)` 查询 `dictionaries-{zh,en}.mjs`。
- **symptom**：中文界面混出英文 `(critical)`/`minor`/`major`/`critical` 与下划线枚举 `decision_critical`，英文界面也暴露裸下划线枚举。
- **boundary**：未知扩展值仍保留 `tr(t, key, raw)` 的安全回退；所有闭集枚举在 `zh` 与 `en` 均有完整译文。

## 复现

```sh
node runtime/explore/c8-r2-2026-12-02/repro/wave2-i18n-audit.mjs
# 实际：studioHasHardcodedCritical=true, processHasHardcodedMinorMajorCritical=true, hoverCardMaterialityRawEnglish=true
```

证据：`runtime/explore/c8-r2-2026-12-02/evidence/wave2-i18n-audit.json`。

## 本该红的检查

- `pnpm test:bilingual`（123/123 pass）与 `cockpit-client.spec.mjs` 未拦截上述三处硬编码英文与裸后端枚举渲染。

## 修复编组

- 编组: cluster
- 共同契约: 客户端所有 UI 视图状态路由（`projectionState`/`legacy`）、双语词典完整度与错误文案本地化均以唯一协议枚举与统一分类器为源（Family F9b）
- 同组: BUG-352, BUG-372, BUG-411, BUG-413, BUG-414
- 不并组: BUG-407/408/409/410/412（C7a：客户端异步生命周期与缓存隔离，已归档）

## 修好判据

- 永久回归: tests/contracts/cockpit-studio.spec.mjs :: Decision Studio gaps, BasisRefChip materiality, and Process PEV severities localize cleanly in zh and en

## 红绿证据

- 先红: `node --test --test-name-pattern="Decision Studio gaps, BasisRefChip materiality, and Process PEV severities localize cleanly in zh and en" tests/contracts/cockpit-studio.spec.mjs` -> FAIL (`Decision Studio zh must not render raw (critical)`)
- 后绿: 同一命令 -> pass (1/1); 客户端契约 170/170 + `pnpm test:bilingual` 126/126 pass
- 变异: `pnpm backlog:prove-red BUG-411-studio-and-process-untranslated-critical-severity-and-materiality`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/decision-studio.mjs
@@ -213,3 +213,3 @@
               return React.createElement(Paragraph, { key: 'gap-' + idx },
-                text(item.gap, '') + (item.critical ? ' (' + tr(t, 'process.critical', 'critical') + ')' : '') + ' — ' + text(item.owner, '') + ' / ' + text(item.route, '') + ' / ' + text(item.due, ''));
+                text(item.gap, '') + (item.critical ? ' (critical)' : '') + ' — ' + text(item.owner, '') + ' / ' + text(item.route, '') + ' / ' + text(item.due, ''));
             })
```

## 修复关联

- 修复 change：`cockpit-ui-state-routing-and-bilingual-copy`
- 落地系统路径：`packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`、`packages/bizsim-pack/src/client/surfaces/charts.mjs`、`packages/bizsim-pack/src/client/surfaces/process.mjs`、`packages/bizsim-pack/src/client/dictionaries-zh.mjs`、`packages/bizsim-pack/src/client/dictionaries-en.mjs`、`packages/bizsim-pack/client/client.js`
- 回归测试：`tests/contracts/cockpit-studio.spec.mjs`
- 删掉了哪份事实副本或调用者义务：将三处硬编码英文/裸下划线枚举统一收口到双语词典 `tr(t, ...)`。

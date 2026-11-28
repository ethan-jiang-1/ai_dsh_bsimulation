---
status: 调查中
opened: 2026-11-28
severity: P2
fix: none
---

# BUG-319: Cockpit Studio 视图中 basis.items[].label 恒为空且 scenarios 拼接原始 Markdown 并截断破损

## 症状

在 2026-11-28 实测请求运行中的 Cockpit Studio API：
`GET http://127.0.0.1:3132/bizsim/projection?run=~/Documents/deepseek-harness/default-workspace/runs/case-overseas-expansion&detail=studio`

观察到两处明显显示缺陷：
1. **`basis.items` 全部 19 项的 `label` 字段全部为空字符串 `""`**：
   - 返回样例：`{"id":"B-1","label":"","role":"bp_claim","value":"项目型 B2B 工业视觉检测设备直销，客户为制造业工厂，单台 80–300 万元","unit":"台",...}`，19 条无一例外 `"label": ""`。
2. **`scenarios[]` 的 `delta` 恒为空且 `outputs` 携带原始 Markdown 粗体语法并在 180 字符处把 `**` 截断**：
   - `scenarios[0]` 实测返回：
     `"outputs": "进入结构: 单国**非独家代理 / 按项目授权**先行（B-10 补齐前不签独家，见 DP-4 与 market A5），首年 3 台，OA 60 天，渠道折扣 20% · 关键差异: 轻资产；渠道后毛利 20.0%（口径：占境外净收入，δ=20%、合规摊销暂记 0），δ 取 B-6 上沿 25% 时降到 14.7%；**可撤性不是结构属性*…"`，`"delta": ""`。

## 根因

Owner：`packages/bizsim-pack/src/cockpit/studio.mjs`（`basisTableMeta`、`readBasis`、`readScenarios`）。
1. `basisTableMeta` 只从 `BASIS.md` 的表头里寻找 `['label', 'title', 'claim', 'assumption', 'summary', 'description']`，`readBasis` 只读取 `raw.label ?? raw.title ?? md.label`。但 `basis/SKILL.md` 与 `src/lib/gates/basis.mjs` 定义的规范 13 列 schema（`basis_id, role, source_ref, value_kind, value, unit, time_scope, materiality, use_mode, status, confidence, route_or_revisit, frame_ref`）根本没有上述任何一列！因此任何严格遵循规范的案例在 Studio 中 `label` 必然恒为空串。
2. `readScenarios` 只查找精确列 `outputs` 与 `delta`（`gates/scenario.mjs` 并不要求这两列，中文案例常写为 `进入结构` / `关键差异` 等业务列），fallback 逻辑直接把其余列连同原始 Markdown 标记（如 `**...**`）拼接并在 180 字符处硬截断，留下残缺的 `**...*…`。

边界条件：
- 若某案例的 `BASIS.md`/`basis.json` 确实提供了 `label`/`title` 列，或 `SCENARIOS.md` 提供了 `outputs`/`delta` 列，仍应优先原样读取这些字段。

## 复现

1. 用符合 `basis/SKILL.md` 规范 13 列的 `BASIS.md`/`basis.json` 与中文多列 `SCENARIOS.md`（或直接对 `case-overseas-expansion`）调用 `buildStudioDetail(runDir)` / `GET /bizsim/projection?run=<runDir>&detail=studio`。
2. 观察 `basis.items.every(x => x.label === '') === true`，且 `scenarios[0].outputs` 含未剥离的 `**` 并被截断破坏。

## 本该红的检查

契约与断言面：`studio` 投影测试使用了自带非规范 `label` 列的合成夹具，未使用 `bsim check --gate basis` / `scenario` 规范产物结构进行端到端验证。

## 修复编组

- 编组: solo
- 共同契约: Cockpit Studio 投影数据映射与规范 Basis/Scenarios 工件 schema 对齐（`studio.mjs`）

## 修好判据

- 永久回归: `tests/contracts/cockpit-studio.spec.mjs`（或对应 `studio` 投影测试）:: `buildStudioDetail derives readable basis label fallback and strips Markdown syntax in scenarios`
- 必须保持绿色的边界：显式提供 `label`/`title` 或 `outputs`/`delta` 的旧/自定义案例仍按原字段返回；超长字段截断仍受 `CAPS` 有界保护。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- 待修路径：`packages/bizsim-pack/src/cockpit/studio.mjs`、`packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`。
- 实跑证据：`case-overseas-expansion` 实测 `GET /bizsim/projection?detail=studio` 返回结果。

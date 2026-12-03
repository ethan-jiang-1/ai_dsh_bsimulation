---
status: 已修
opened: 2026-12-02
severity: P2
fix: cockpit-ui-state-routing-and-bilingual-copy
review: agent
reviewed: 2026-12-03
reviewer: subagent:631155ee-b3b3-4daa-a18f-a6a36a94fcec
review_note: C7b cockpit-ui-state-routing-and-bilingual-copy verified on 30a41ea0: 170/170 client tests + 126/126 bilingual tests PASS, 5/5 backlog:prove-red RED->GREEN PASS, verify:fast 21/21 PASS, independent read-only review PASS
---

# BUG-352: decision cards render raw protocol ids (candidate_selection, block_disposition) in both locales

## 症状

`hitl.*` 字典缺 3 个决策类型和 5 个选项键，渲染点 `tr(t, 'hitl.' + type, type)` 的回退值是枚举本身，界面直接显示协议 id：

- Brief 决策卡：标题下第二行 = `candidate_selection`；"下一步: 待你决定：candidate_selection"
- Process「人工决策」明细：`DEC-001 · candidate_selection` / `select · 人工 · 已确认`、`DEC-003 · block_disposition` / `block · 人工 · 已确认` —— 相邻行却是中文（`DEC-002 · 基准授权` / `批准 · 模拟 · 已确认`）
- ambient chip 也带 `candidate_selection`

确定性读数（CDP，1280×860）：zh Process 可见文本节点 121 个，其中 4 个是裸枚举 `["candidate_selection","select","block_disposition","block"]`；切到 en 后**同样 4 个**（en 下也应显示 "Candidate selection"/"Block disposition"）。同场景 CJK 残留 = 0，说明语言切换本身没问题，缺口在字典。

静态补证（独立核对）：

```text
字典现有 hitl 键（zh/en 相同）：frame_run, basis_authorize, review_route, candidate_disposition, blocked
DECISION_TYPES 还有：research_approve, block_disposition, candidate_selection
DECISION_OPTIONS 还缺：select, build_alternatives, block, resume, supersede
```

契约出处：`docs/architecture/cockpit-copy.md` 规则 1（枚举值要译）、规则 5（缺键渲染 key 本身是 bug）；CHARTER §10 "every user-facing string is a dictionary key present in both zh and en"。

## 根因

- **trigger**：Brief / Process / ambient chip 渲染 `DECISION_TYPES` 或 `DECISION_OPTIONS` 中的动态词典键（`'hitl.' + type`、`'hitl.option.' + option`）。
- **mechanism**：`packages/bizsim-pack/src/client/dictionaries-{zh,en}.mjs` 缺少 `research_approve`、`block_disposition`、`candidate_selection` 三个决策类型键以及 `select`、`build_alternatives`、`block`、`resume`、`supersede` 五个选项键，导致 `tr(t, key, fallback)` 直接回退显示裸协议 ID。
- **symptom**：中英文界面均直接暴露 `candidate_selection`、`block_disposition`、`select`、`block` 等裸下划线枚举值。
- **boundary**：与 `packages/bizsim-pack/src/lib/decisions.mjs::DECISION_OPTIONS` 唯一事实源对齐，所有决策类型与选项在 `zh` 与 `en` 词典中保持 100% 完备且与协议枚举文本不同。

## 复现

```sh
node runtime/explore/c8-2026-12-02/repro/probe-i18n.mjs     # CDP：统计裸枚举节点
grep -o "'hitl\.[a-z_]*'" packages/bizsim-pack/src/client/dictionaries-zh.mjs | sort -u
grep -n "DECISION_TYPES = \|DECISION_OPTIONS = " packages/bizsim-pack/src/lib/ledger.mjs
```

证据：`runtime/explore/c8-2026-12-02/evidence/`（zh/en 的 DOM 文本节点清单、截图）。

## 本该红的检查

- **契约**：`tests/contracts/cockpit-client.spec.mjs` 只校验**静态** `tr(t, '字面量')` 的键；`'hitl.' + type` 是动态键，contract 看不见。
- **双语矩阵**：没有测试遍历 `DECISION_TYPES × DECISION_OPTIONS` 断言每个枚举都有 zh 与 en 词条。

## 修复编组

- 编组: cluster
- 共同契约: 客户端所有 UI 视图状态路由（`projectionState`/`legacy`）、双语词典完整度与错误文案本地化均以唯一协议枚举与统一分类器为源（Family F9b）
- 同组: BUG-352, BUG-372, BUG-411, BUG-413, BUG-414
- 不并组: BUG-407/408/409/410/412（C7a：客户端异步生命周期与缓存隔离，已归档）

## 修好判据

- 永久回归: tests/contracts/cockpit-client.spec.mjs :: bilingual hitl dictionaries cover every DECISION_TYPES and DECISION_OPTIONS member from decisions.mjs

## 红绿证据

- 先红: `node --test --test-name-pattern="bilingual hitl dictionaries cover every DECISION_TYPES and DECISION_OPTIONS member from decisions.mjs" tests/contracts/cockpit-client.spec.mjs` -> FAIL (`ZH missing hitl.research_approve`)
- 后绿: 同一命令 -> pass (1/1); 客户端契约 170/170 + `pnpm test:bilingual` 126/126 pass
- 变异: `pnpm backlog:prove-red BUG-352-hitl-dictionary-missing-decision-types`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/dictionaries-zh.mjs
+++ b/packages/bizsim-pack/src/client/dictionaries-zh.mjs
@@ -226,5 +226,2 @@
       'hitl.review_route': '路线选择',
-      'hitl.research_approve': '研究批准',
-      'hitl.block_disposition': '阻塞处置',
-      'hitl.candidate_selection': '候选方案选择',
       'hitl.candidate_disposition': '采纳决定',
```

## 修复关联

- 修复 change：`cockpit-ui-state-routing-and-bilingual-copy`
- 落地系统路径：`packages/bizsim-pack/src/client/dictionaries-zh.mjs`、`packages/bizsim-pack/src/client/dictionaries-en.mjs`、`packages/bizsim-pack/client/client.js`
- 回归测试：`tests/contracts/cockpit-client.spec.mjs`
- 删掉了哪份事实副本或调用者义务：新增以 `packages/bizsim-pack/src/lib/decisions.mjs::DECISION_OPTIONS` 为单源的双语完整度测试，彻底消灭 `hitl.*` 动态键遗漏。

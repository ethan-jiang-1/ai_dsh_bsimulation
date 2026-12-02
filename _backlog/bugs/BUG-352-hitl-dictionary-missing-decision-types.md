---
status: 调查中
opened: 2026-12-02
severity: P2
fix: none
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

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号； -->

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

- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

- 永久回归: <file> :: <test title>

## 红绿证据

- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。 -->

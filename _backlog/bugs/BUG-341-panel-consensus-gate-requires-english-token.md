---
status: 调查中
opened: 2026-12-02
severity: P1
fix: none
---

# BUG-341: panel unanimous verdict passes only when the consensus sentence contains an English token

## 症状

三席全为 `conditional` 时，panel 门禁要求结论句里出现英文 verdict token：

- en 案 consensus `All three seats are conditional` → **PASS panel**（0 error）
- zh 案 consensus `三席一致：有条件支持，须在流失率证据落定后再放款。` → **FAIL panel**，唯一错误：
  `PANEL consensus "三席一致：有条件支持，须在流失率证据落定后再放款。" does not agree with the verdicts (all conditional)`
- 在 zh 句尾追加一个英文单词 `conditional` → **PASS**（0 error）

即门禁结论只取决于一个与语义无关的英文关键词：只换语言、其余逐字相同，结论翻转。

契约出处：expert-panel spec 只在**分歧**时要求写 `mixed`/`split` 或"分歧"，对全票一致没有任何英文 token 要求；BUG-320 修的是分歧分支。owner 初判：`packages/bizsim-pack/src/lib/gates/panel.mjs`。默认 `language=zh`（`src/lib/state.mjs::DEFAULT_LANGUAGE`）的案件会红。

同族：BUG-342（门禁的英文假设）、BUG-343（数值解析的地区假设）。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号；
     说出哪些相邻路径必须不受影响（boundary），以及什么观察能证伪它。 -->

## 复现

```sh
# en 对照：PASS
pnpm -s bsim check runtime/explore/c7-2026-12-02/ws/runs/case-x2a-panel-en-unanimous --gate panel
# zh 全票一致：FAIL，唯一错误是 consensus 不含英文 token
pnpm -s bsim check runtime/explore/c7-2026-12-02/ws/runs/case-x2b-panel-zh-unanimous --gate panel
```

两份 fixture 的 panel 结构、verdict、席位内容只差 consensus 句子的语言。证据：`runtime/explore/c7-2026-12-02/evidence/case-x2*/`。

## 本该红的检查

- **语言矩阵**：panel 门禁没有 zh 全票一致的负例；双语等价从未被断言过。
- **蜕变**：`bsim check` 没有任何"只换语言、gate 结论必须一致"的测试面。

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

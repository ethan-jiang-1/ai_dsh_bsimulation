---
status: 已修
opened: 2026-12-03
severity: P2
fix: brief-pack-and-structure-gate-integrity
review: agent
reviewed: 2026-12-03
reviewer: subagent:cd7fc9dd-b65c-45e4-ab3d-5b7a22f9c9da
review_note: PASS by subagent:cd7fc9dd-b65c-45e4-ab3d-5b7a22f9c9da on 1e2c2b15; backlog:prove-red RED->GREEN PASS; 107/107 pack/brief/artifact tests + c5-test-spec PASS
---

# BUG-415: bsim pack drops every panel verdict via shadowed text(), reads wrong brief_digest path, and drops valid integer ask.recommended

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C7（`runtime/explore/c7-r2-2026-12-02/`）。

## 症状

`packages/bizsim-pack/src/lib/pack.mjs` 存在三处确定性静默丢数据缺陷：
1. **全部 panel verdict 被静默吞掉**：合法 v11 案件写入有效 `panel/verdicts/finance.json` 后运行 `bsim pack`，`### 评审` 下恒输出 `- finance.json：未提供`。根因：`pack.mjs:201` 定义了局部变量 `const text = caseText(...)` 遮蔽模块级函数 `text(value, fallback)`，第 207 行调用 `text(verdict.lens, ...)` 必抛 `TypeError: text is not a function`，被第 208 行空 `catch` 吞掉。
2. **footer 指纹永远读不到 `brief_digest`**：`bsim brief --write` 将 `brief_digest` 写入 `DECISION.json` 的 `provenance.brief_digest`，而 `pack.mjs:256` 读 `brief?.brief_digest`（恒为 `undefined`），静默回退为 `source_basis_digest`。
3. **合法整数索引 `ask.recommended = 0` 被静默丢弃**：`validateBrief` 明确接受整数索引 `0`（`bsim brief --write` 与 `check --gate brief` 均 PASS），但 `pack.mjs:355` 调 `text(ask.recommended, c.notProvided)` 只认字符串，导致 `zh`/`en` 均输出 `未提供` / `Not provided`。

预期行为出处：`openspec/specs/artifacts/decision-brief/spec.md`（The decision pack renders one page and degrades explicitly）。

## 根因

- **trigger**：在含有效 `panel/verdicts/*.json`、`provenance.brief_digest` 或整数索引 `ask.recommended = 0` 的 v9+ 案件上运行 `renderDecisionPack` / `bsim pack`。
- **mechanism**：`packages/bizsim-pack/src/lib/pack.mjs` 存在三处读取错误：(1) `panelAppendix` 内局部变量 `const text = caseText(...)` 遮蔽模块函数 `text(value, fallback)`，调用 `text(verdict.lens, ...)` 必抛 `TypeError` 并被 `catch` 吞掉；(2) `footer` 读取 `brief?.brief_digest` 而非 `writeBrief` 写入的 `brief?.provenance?.brief_digest`；(3) `renderDecisionPack` 对 `ask.recommended` 直接调仅认字符串的 `text(ask.recommended, c.notProvided)`，把合法整数索引 `0` 丢弃为 `未提供`/`Not provided`。
- **symptom**：`bsim pack` 恒丢弃所有 panel verdict、footer 指纹回退到 `source_basis_digest` 而非 `brief_digest`、整数 `ask.recommended = 0` 渲染为 `未提供` / `Not provided`。
- **boundary**：损坏 JSON 的 verdict 文件仍按行降级为 `<file>：未提供`，缺失 `brief_digest` 时仍回退到 `source_basis_digest` / `未提供`，字符串型 `ask.recommended` 与空推荐保持原行为。

## 复现

```sh
node --test --test-name-pattern="renderDecisionPack renders panel verdicts, provenance brief_digest, and integer ask\.recommended" tests/lib/delivery/pack.e2e.mjs
```

## 本该红的检查

- `pack.mjs` 单测未验证渲染后 markdown 包含具体 panel verdict 文本、`provenance.brief_digest` 指纹与整数索引 `ask.recommended = 0`。

## 修复编组

- 编组: cluster
- 共同契约: decision-brief 校验/渲染、一页纸决策包与多候选 structure 门禁必须保真读取并校验所有合法字段与候选路径（Family F4）
- 同组: BUG-415, BUG-416, BUG-423
- 不并组: BUG-341/342/417/418/419/420/424（双语与占位符门禁契约，已在 C5a 归档）；BUG-343/421/422（数值计算与 scenario 门禁契约，已在 C5b 归档）

## 修好判据

- 永久回归: tests/lib/delivery/pack.e2e.mjs :: renderDecisionPack renders panel verdicts, provenance brief_digest, and integer ask.recommended

## 红绿证据

- 先红: `node --test --test-name-pattern="renderDecisionPack renders panel verdicts, provenance brief_digest, and integer ask\.recommended" tests/lib/delivery/pack.e2e.mjs` -> FAIL (`- finance.json：未提供`, footer fell back to `source_basis_digest`, `推荐：未提供`)
- 后绿: 同一命令 -> pass (1/1); 5 套 pack/brief/artifact/comparison 套件 121/121 pass
- 变异: `pnpm backlog:prove-red BUG-415-pack-panel-appendix-shadowed-text-and-digest-and-rec-index`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/pack.mjs
+++ b/packages/bizsim-pack/src/lib/pack.mjs
@@ -279,11 +279,7 @@ function footer(runDir, state, brief, c) {
     line('FINAL', finalLabel(runDir, c), c),
     line(c.caseLabel, text(state.run_id, path.basename(runDir)), c),
     line(c.asOf, text(state.updated_at, c.notProvided), c),
-    line(
-      c.digest,
-      text(brief?.provenance?.brief_digest, text(brief?.brief_digest, text(brief?.provenance?.source_basis_digest, c.notProvided))),
-      c,
-    ),
+    line(c.digest, text(brief?.brief_digest, text(brief?.provenance?.source_basis_digest, c.notProvided)), c),
   ];
 }
 
@@ -382,7 +378,7 @@ export function renderDecisionPack(runDir) {
     '',
     ...(ask.options ?? []).map((option, index) => `${index + 1}. ${text(option.label, c.notProvided)}${option.consequence ? ` — ${option.consequence}` : ''}`),
     '',
-    line(c.recommended, recommendedLabel(ask, c), c),
+    line(c.recommended, text(ask.recommended, c.notProvided), c),
     '',
     `## ${c.review}`,
     '',
```

## 修复关联

- 修复 change：`brief-pack-and-structure-gate-integrity`
- 落地系统路径：`packages/bizsim-pack/src/lib/pack.mjs`
- 回归测试：`tests/lib/delivery/pack.e2e.mjs`
- 删掉了哪份事实副本或调用者义务：`pack.mjs` 消除局部变量对 `text()` 的遮蔽，按单事实源读取 `provenance.brief_digest` 并将合法整数 `ask.recommended` 解析为选项标签。

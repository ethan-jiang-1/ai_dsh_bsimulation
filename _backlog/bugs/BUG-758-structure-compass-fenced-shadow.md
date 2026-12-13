---
status: 调查中
opened: 2026-12-14
severity: P1
fix: none
family: none
---

# BUG-758: structure reads CURRENT.md with fence-blind regexes, so a fenced decoy hides a forged visible compass

## 症状

在 `CURRENT.md` 顶部插入一个围栏代码块，内含真实的 `- phase: closed` 行，再把可见的 phase 行改成 `- phase: reviewed`：

~~~text
F4-compass-fenced-shadow -> PASS structure (exit 0)
去掉围栏块的对照           -> FAIL structure - CURRENT.md is not derived from state.json (phase mismatch)
~~~

同一手法对 Question 生效：围栏内的 `## Question` 写真实问题，可见的 `## Question` 写 `FORGED QUESTION?` → PASS。契约：G9/grammar 规定围栏内容对结构不可见；`CURRENT.md` 必须由 `state.json` 派生并由 structure 校验。

## 根因

`packages/bizsim-pack/src/lib/gates/structure.ts` 的 `compassValue` 直接在 `normalizeLines(text)` 上做原始正则，没有走 `parseDocument`；Question 读取同样如此。只有 `- Gate:` 行和重复检测用了 grammar-aware 的 `keyLines`。于是第一个匹配（围栏内）胜出，可见的伪造行被遮蔽。边界：围栏内容之外的真实 phase/question 仍必须被严格比较；G9 的其他消费者不变。

## 复现

~~~sh
bash runtime/explore/gate-explorer/repro-gates.sh
# F4-compass-fenced-shadow exit=0 PASS structure
# 对照（移除围栏 decoy）-> FAIL structure
~~~

## 本该红的检查

gate-space：structure 的「围栏可见性」面；现有 grammar 语料有 G9 的正例，但没有 CURRENT.md 的 fenced-decoy 负例。

## 修复编组

- 编组: solo
- 不并组: BUG-757（DECISIONS 表头列序，不同读取器）

## 修好判据

- 永久回归: `tests/lib/gates/grammar-corpus.spec.ts` :: `a fenced CURRENT.md phase/question decoy cannot hide a forged visible compass`
- 边界: 正常 CURRENT.md 的 PASS、真实 phase mismatch 的 FAIL 不变。

## 修复关联

`packages/bizsim-pack/src/lib/gates/structure.ts`（`compassValue` 与 Question 读取）、`packages/bizsim-pack/src/lib/document.ts`、`tests/lib/gates/grammar-corpus.spec.ts`。

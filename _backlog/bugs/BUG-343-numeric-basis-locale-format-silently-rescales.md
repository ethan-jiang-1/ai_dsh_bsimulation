---
status: 调查中
opened: 2026-12-02
severity: P1
fix: none
---

# BUG-343: 1.234,56 in a basis value is silently read as 1.23456 (1000x low), and the wrong number passes the gate

## 症状

basis 里用 `1.234,56`（德语式千分位 + 小数逗号，在 EUR 案件里完全合法的书面格式）写数值时，数值解析把 `,` 当千分位删掉、把 `.` 当小数点，读成 `1.23456`：

```text
输入 1.234,56（诚实值 1 234.56 → scenario 计算的 1481472.00 EUR）
bsim calc → M-1 calc.revenue.v1 = 1481.47 EUR        ← 静默 1000× 低估，无任何告警
```

后果不是"读不懂就拒绝"，而是**错值过闸**：

- 诚实写 `1481472`：`bsim check --gate scenario` → **FAIL** `derived metric M-1 output 1481472 != computed 1481.47`
- 照着门禁数字写 `1481.47`：`bsim check --gate scenario` → **PASS**

对照：en `1,234.56` → 1481472（正确）；en `1234.56` → 1481472（正确）；全角数字 `１２３４.５６` → 明确 FAIL（fail-closed，可接受）。

契约出处：没有任何成文规则说 basis 数值只接受英文千分位；`Derived metrics use a registered formula` 要求数值可复算，静默 1000× 不满足。owner 初判：`packages/bizsim-pack/src/lib/calc.mjs` 的数值归一（gate 侧同逻辑 `src/lib/gates/scenario.mjs`）。

同族：BUG-341、BUG-342（同属"门禁/解析默认只对英文与 en 数值格式成立"）。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号；
     说出哪些相邻路径必须不受影响（boundary），以及什么观察能证伪它。 -->

## 复现

```sh
R=runtime/explore/c7-2026-12-02/ws/runs
pnpm -s bsim calc $R/case-x6b-num-comma-honest                        # 1481.47 EUR（应为 1481472）
pnpm -s bsim check $R/case-x6b-num-comma-honest --gate scenario      # FAIL: 1481472 != 1481.47
pnpm -s bsim check $R/case-x6c-num-comma-copied --gate scenario      # PASS（用了被算错的 1481.47）
pnpm -s bsim calc $R/case-x6e-num-thousands                          # 1481472 EUR（en 对照，正确）
```

证据：`runtime/explore/c7-2026-12-02/evidence/case-x6*/`（含 `evidence/model.json` 中写入的 `output=1481.47`）。

## 本该红的检查

- **类型/输入面**：数值解析没有"地区格式必须拒绝或正确换算"的负例；`1.234,56` 从未被喂过。
- **闭环**：scenario 门禁只比较"输出 vs 重算"，不校验重算本身是否丢了量级；没有"同一数值不同书写必须同值"的断言。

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

---
status: 修就绪
opened: 2026-12-14
severity: P1
fix: artifact-fact-propagates-to-views
family: artifact-fact-propagation
---

# BUG-757: final reads the D-ID status from a fixed cell, so a reordered register closes on a rejected judgment

## 症状

把 `assessment/DECISIONS.md` 的列顺序改成合法但不同的顺序（`status` 在第 8 列、`plan_effect` 在第 7 列），同一行 `status: rejected`、`plan_effect: accepted`，`FINAL.md` 的 Key judgments 引用 `D-001`：

~~~text
F3-assessment     -> PASS assessment (exit 0)
F3-final          -> PASS final      (exit 0)
F3-advance-closed -> exit 0, phase closed
~~~

标准列序的同一行（status 在第 7 列）则正确 `FAIL final - FINAL Key judgments cites D-001 with status rejected, not accepted/revised`。契约：`openspec/specs/artifacts/assessment/spec.md` 只允许 accepted/revised 的 D-ID 支撑结论；语法不规定列序。

## 根因

`packages/bizsim-pack/src/lib/gates/final.ts` 用 `const status = cells[6]` 与 `cells.length >= 9` 取状态，而 `assessment.ts` 按表头解析 `status` 列。列重排后，`status` 位置读到的是 `plan_effect`（accepted），于是被 rejected 的裁决被当作 settled。边界：标准列序的既有 reject/draft 拒绝必须保持；assessment 的按名解析是正确参照。

## 复现

~~~sh
bash runtime/explore/gate-explorer/repro-gates.sh
# F3-assessment exit=0 PASS / F3-final exit=0 PASS / F3-advance-closed exit=0 phase closed
# 对照：同一文件按标准列序 -> FAIL final
~~~

## 本该红的检查

gate-space：final 的「按名解析共享列」面从未被测试；现有矩阵只写标准列序。

## 修复编组

- 编组: cluster
- 共同契约: 每个消费者/派生视图都不对输入做硬编码假设，而是从产物的权威事实派生（表头、围栏、路径、kind、错误码、容器宽度）。（family: `artifact-fact-propagation`）
- 同组: BUG-758-structure-compass-fenced-shadow, BUG-759-pack-brief-state-omitted, BUG-760-brief-directory-final, BUG-761-final-absolute-evidence, BUG-764-migrate-panel-label, BUG-766-cases-long-token-overflow, BUG-769-unreadable-runs-empty, BUG-770-intake-rail-confirmed, BUG-775-gate-diagnostics-duplicated, BUG-776-cockpit-final-projection-directory, BUG-777-cockpit-error-text, BUG-778-cli-raw-diagnostics（主卡 BUG-760-brief-directory-final）
- 不并组: BUG-750（PEV 的写入归因）、BUG-761（final 的证据路径）——一条是受治理写入的归因，一条是同一读取规则的另一面
- 落地顺序: 2/3

## 修好判据

- 永久回归: `tests/lib/gates/gate-strength.spec.ts` :: `final resolves D-ID status by header and refuses a rejected judgment`
- 边界: 标准列序、accepted/revised 的正常通过不变。

## 修复关联

`packages/bizsim-pack/src/lib/gates/final.ts`（D-ID 状态读取）、`packages/bizsim-pack/src/lib/gates/assessment.ts`（共享列解析）、`tests/lib/gates/gate-strength.spec.ts`。

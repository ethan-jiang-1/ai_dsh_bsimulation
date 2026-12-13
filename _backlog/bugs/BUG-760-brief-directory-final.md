---
status: 修就绪
opened: 2026-12-14
severity: P1
fix: artifact-fact-propagates-to-views
family: artifact-fact-propagation
---

# BUG-760: The brief gate passes when deliverables/FINAL.md is a directory

## 症状

把 `deliverables/FINAL.md` 换成同名目录后：

~~~text
bsim check <case> --gate brief  -> PASS brief (exit 0)
bsim brief <case> --write       -> bsim: deliverables/FINAL.md is a directory, not a regular file (exit 2)
bsim check <case> --gate final  -> FAIL final - deliverables/FINAL.md is not a regular file inside the case
~~~

同一被替换的交付物，writer 与 final gate 拒绝，brief gate 却通过，且 FINAL 区域 digest/占位检查被静默跳过。契约：`run/gates` 要求各 FINAL 消费者对「可用性」一致（BUG-744/745 的契约延伸）。

## 根因

`packages/bizsim-pack/src/lib/gates/brief.ts` 用 `const final = finalFile(runDir); if (final.isFile) { ... }` 包裹 FINAL 区域检查，但没有 `else if (final.exists)` 分支；BUG-745 把该分支加到了 writer 的 preflight，gate 未加。边界：FINAL 缺失时仍应 absent（不是错误）；正常文件路径不变。

## 复现

~~~sh
bash runtime/explore/gate-explorer/repro-gates.sh
# F6-brief-json exit=0 PASS
# F6-brief-write exit=2
# F6-final-json exit=1
~~~

## 本该红的检查

gate-space：brief gate 的「产物 kind」面；BUG-745 的回归只测 writer。

## 修复编组

- 编组: cluster
- 共同契约: 每个消费者/派生视图都不对输入做硬编码假设，而是从产物的权威事实派生（表头、围栏、路径、kind、错误码、容器宽度）。（family: `artifact-fact-propagation`）
- 同组: BUG-757-final-status-positional, BUG-758-structure-compass-fenced-shadow, BUG-759-pack-brief-state-omitted, BUG-761-final-absolute-evidence, BUG-764-migrate-panel-label, BUG-766-cases-long-token-overflow, BUG-769-unreadable-runs-empty, BUG-770-intake-rail-confirmed, BUG-775-gate-diagnostics-duplicated, BUG-776-cockpit-final-projection-directory, BUG-777-cockpit-error-text, BUG-778-cli-raw-diagnostics（主卡）
- 不并组: BUG-754（state.json 可写）、BUG-768（事务）——那是谁能写、怎么提交
- 落地顺序: 2/3

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.ts` :: `the brief gate fails a FINAL that is a directory`
- 边界: FINAL 缺失、正常 FINAL 的既有行为不变。

## 修复关联

`packages/bizsim-pack/src/lib/gates/brief.ts`、`packages/bizsim-pack/src/lib/read.ts`（`finalFile`）、`tests/lib/gates/artifact-gates.spec.ts`。
